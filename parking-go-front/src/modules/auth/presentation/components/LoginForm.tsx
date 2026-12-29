import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useAuth } from '../hooks/useAuth';
import { showToast } from '../../../../core/utils/toastr';
import { postAuthPath } from '../../domain/reservationNavigation';
import { preloadRoleWorkspace } from '../../../../core/routing/routePreloader';

export const LoginForm = () => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [code, setCode] = useState('');
    
    const { login, challengeToken, verifyTwoFactor, cancelTwoFactor, loading, error, success, setError } = useAuth();
    const navigate = useNavigate();
    const [reservationParams] = useSearchParams();

    const handleLoginSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (challengeToken) {
            if (!/^\d{6}$/.test(code)) { setError('Introduce un código de seis dígitos.'); return; }
            const authenticated = await verifyTwoFactor(code);
            setCode('');
            if (authenticated) navigate(postAuthPath(authenticated.role, reservationParams.get('parkingId')));
            return;
        }
        
        if (!email.trim() || !password) {
            const validationMessage = 'Por favor complete el correo electrónico y la contraseña.';
            setError(validationMessage);
            showToast.warning(validationMessage, 'Acceso');
            return;
        }

        const user = await login(email, password);
        setPassword('');
        if (user) {
            preloadRoleWorkspace(user.role);
            setTimeout(() => {
                navigate(postAuthPath(user.role, reservationParams.get('parkingId')));
            }, 1000);
        }
    };

    return (
        <div className="auth-form-panel active">
            {error && (
                <div className="auth-feedback-toast error" style={{ display: 'flex' }}>
                    <i className="fa-solid fa-triangle-exclamation"></i> <span>{error}</span>
                </div>
            )}
            {success && (
                <div className="auth-feedback-toast success" style={{ display: 'flex' }}>
                    <i className="fa-solid fa-circle-check"></i> <span>{success}</span>
                </div>
            )}

            <form onSubmit={handleLoginSubmit} noValidate>
                {challengeToken ? <>
                    <h3>Verificación en dos pasos</h3>
                    <p>Introduce el código de tu aplicación autenticadora. El desafío vence en cinco minutos.</p>
                    <label className="form-label" htmlFor="login-two-factor">Código de autenticación</label>
                    <input className="form-control" id="login-two-factor" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={event => setCode(event.target.value.replace(/\D/g, ''))} autoFocus />
                    <button className="btn-auth-submit" disabled={loading || !/^\d{6}$/.test(code)} type="submit">{loading ? 'Verificando…' : 'Verificar código'}</button>
                    <button className="btn btn-outline" disabled={loading} type="button" onClick={() => { cancelTwoFactor(); setCode(''); }}>Volver al inicio de sesión</button>
                </> : <>
                <div className="form-group">
                    <label className="form-label" htmlFor="login-email">
                        Correo Electrónico <span className="required-star">*</span>
                    </label>
                    <div className="input-icon-wrapper">
                        <i className="fa-solid fa-envelope input-icon"></i>
                        <input type="email" id="login-email" className="form-control"
                            placeholder="ejemplo@parkingo.bo" required 
                            value={email} onChange={e => setEmail(e.target.value)} />
                    </div>
                </div>

                <div className="form-group">
                    <label className="form-label" htmlFor="login-password">
                        Contraseña <span className="required-star">*</span>
                    </label>
                    <div className="input-icon-wrapper">
                        <i className="fa-solid fa-lock input-icon"></i>
                        <input type={showPassword ? 'text' : 'password'} id="login-password" className="form-control"
                            placeholder="••••••••••••" required 
                            value={password} onChange={e => setPassword(e.target.value)} />
                        <button type="button" className="btn-toggle-password" title="Mostrar/ocultar contraseña"
                            onClick={() => setShowPassword(!showPassword)}>
                            <i className={`fa-solid ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`}></i>
                        </button>
                    </div>
                </div>

                <div className="form-options-row">
                    <label className="checkbox-container">
                        <input type="checkbox" id="login-remember" defaultChecked />
                        <span>Recordar mi sesión</span>
                    </label>
                    <Link to={`/auth?mode=forgot-password${reservationParams.get('parkingId') ? `&parkingId=${encodeURIComponent(reservationParams.get('parkingId')!)}` : ''}`} className="forgot-password-link">Olvidé mi contraseña</Link>
                </div>

                <button type="submit" className={`btn-auth-submit ${loading ? 'loading' : ''}`} disabled={loading}>
                    <i className="fa-solid fa-spinner spinner-icon"></i>
                    <span className="btn-text-content">Ingresar a ParkinGo</span>
                </button>
                </>}
            </form>
        </div>
    );
};
