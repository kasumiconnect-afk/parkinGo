import axios from 'axios';
import { clearBrowserSessionData } from '../auth/clearBrowserSessionData';
import { reservationAuthPath, validParkingId } from '../../modules/auth/domain/reservationNavigation';

export const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001';

export const parkingoApi = axios.create({
    baseURL: import.meta.env.VITE_API_URL || `${BACKEND_URL}/api`, 
    headers: {
        'Content-Type': 'application/json',
    },
});

// Interceptor para peticiones
parkingoApi.interceptors.request.use(
    (config) => {
        // Obtenemos el estado de autenticación desde el store de Zustand
        // Nota: En un entorno real, es mejor obtener el token del LocalStorage directamente
        // o del estado de Zustand sin provocar ciclos de importación.
        const token = localStorage.getItem('parkingo_token');
        if (token && !config.url?.startsWith('/public/')) {
            config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
    },
    (error) => {
        return Promise.reject(error);
    }
);

// Interceptor para respuestas
parkingoApi.interceptors.response.use(
    (response) => response,
    (error) => {
        // Manejar errores globales de sesión expirada (401) en rutas protegidas
        const isAuthRequest = error.config?.url?.includes('/auth/');
        const isPublicRequest = error.config?.url?.startsWith('/public/');
        const isOnAuthPage = typeof window !== 'undefined' && window.location.pathname.startsWith('/auth');

        if (error.response?.status === 401 && !isAuthRequest && !isPublicRequest && !isOnAuthPage) {
            console.warn('Sesión expirada o token inválido. Limpiando datos locales y redirigiendo al login...');
            const pendingId = validParkingId(new URLSearchParams(window.location.search).get('reservar'));
            clearBrowserSessionData();
            window.location.href = pendingId ? reservationAuthPath(pendingId) : '/auth?mode=login';
        }
        return Promise.reject(error);
    }
);
