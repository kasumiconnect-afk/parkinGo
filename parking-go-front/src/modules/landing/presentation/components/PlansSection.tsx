import { useRef } from 'react';
import { Link } from 'react-router';

export const PlansSection = () => {
    const track = useRef<HTMLDivElement>(null);
    const scroll = (direction: number) => track.current?.scrollBy({ left: direction * (track.current.clientWidth || 320), behavior: 'smooth' });
    return (
        <section className="section plans-section" id="planes">
            <div className="container">
                <div className="section-header text-center reveal-up">
                    <span className="section-subtitle">MODELO COMERCIAL</span>
                    <h2 className="section-title">Elige la modalidad perfecta para tu parqueo</h2>
                    <p className="section-description">
                        Sin costos ocultos. Diseñado para adaptarse desde un garaje particular de 1 plaza hasta parqueos
                        comerciales de más de 100 espacios.
                    </p>
                    <p>Modalidades y precios de referencia. El registro no contrata ni cobra una suscripción; confirma las condiciones comerciales con ParkinGo.</p>
                </div>

                <div className="pricing-carousel-wrapper">
                    <button className="plans-carousel-nav prev" id="plan-prev-btn" onClick={() => scroll(-1)}
                        aria-label="Anterior plan">
                        <i className="fa-solid fa-chevron-left"></i>
                    </button>
                    <div className="grid grid-3 pricing-grid" id="pricing-grid" ref={track}>
                        
                        <div className="pricing-card reveal-left delay-1">
                            <div className="plan-tag">RECOMENDADO ANFITRIONES</div>
                            <h3 className="plan-title">Modalidad para anfitriones</h3>
                            <div className="plan-price">
                                <span className="price-amount">Consultar</span>
                                <span className="price-period">/ mes</span>
                            </div>
                            <p className="plan-desc">Ideal para garajes, patios, terrenos y parqueos pequeños sin inversión
                                inicial.</p>

                            <div className="plan-fee-highlight">
                                <i className="fa-solid fa-percent"></i> <strong>Condiciones a consultar</strong> según el acuerdo con el parqueo.
                            </div>

                            <ul className="plan-features">
                                <li><i className="fa-solid fa-check"></i> Disponibilidad y plazas registradas</li>
                                <li><i className="fa-solid fa-check"></i> Panel de control de disponibilidad</li>
                                <li><i className="fa-solid fa-check"></i> Tarifas por hora y día</li>
                                <li><i className="fa-solid fa-check"></i> Verificación de placas</li>
                                <li><i className="fa-solid fa-check"></i> Cobro en efectivo o QR con revisión manual</li>
                            </ul>

                            <Link className="btn btn-secondary btn-block" to="/auth?mode=register&role=anfitrion">Registrar espacio particular</Link>
                        </div>

                        <div className="pricing-card popular-card reveal-up delay-2">
                            <div className="popular-badge"><i className="fa-solid fa-star"></i> MÁS POPULAR B2B</div>
                            <h3 className="plan-title">Parqueo Comercial Pro</h3>
                            <div className="plan-price">
                                <span className="price-amount">Consultar</span>
                                <span className="price-period">/ mes</span>
                            </div>
                            <p className="plan-desc">Para empresas y parqueos comerciales que buscan máxima visibilidad y
                                herramientas completas.</p>

                            <div className="plan-fee-highlight">
                                <i className="fa-solid fa-gem"></i> <strong>Condiciones comerciales a acordar</strong> +
                                Publicación en el catálogo.
                            </div>

                            <ul className="plan-features">
                                <li><i className="fa-solid fa-check"></i> Gestión de plazas y reservas</li>
                                <li><i className="fa-solid fa-check"></i> Operadores con acceso según su rol</li>
                                <li><i className="fa-solid fa-check"></i> Ubicación y tarifas en el catálogo</li>
                                <li><i className="fa-solid fa-check"></i> Consulta de reservas del parqueo</li>
                                <li><i className="fa-solid fa-check"></i> Consulta de reportes; exportación general CSV</li>
                            </ul>

                            <Link className="btn btn-accent btn-block" to="/auth?mode=register&role=admin">Registrar parqueo comercial</Link>
                        </div>

                        <div className="pricing-card reveal-right delay-3">
                            <div className="plan-tag">PARA CONDUCTORES</div>
                            <h3 className="plan-title">Tarifa por Reserva Conductor</h3>
                            <div className="plan-price">
                                <span className="price-amount">Según parqueo</span>
                                <span className="price-period">/ reserva</span>
                            </div>
                            <p className="plan-desc">La boleta muestra la tarifa del parqueo y los extras elegidos. No se añade un cargo de plataforma no registrado.</p>

                            <div className="plan-fee-highlight">
                                <i className="fa-solid fa-car"></i> <strong>Información para planificar</strong> tu llegada.
                            </div>

                            <ul className="plan-features">
                                <li><i className="fa-solid fa-check"></i> Reserva inmediata o anticipada</li>
                                <li><i className="fa-solid fa-check"></i> Visualización de mapa en tiempo real</li>
                                <li><i className="fa-solid fa-check"></i> Avisos en el panel de reservas</li>
                                <li><i className="fa-solid fa-check"></i> Ubicación en mapa; tiempos estimados</li>
                                <li><i className="fa-solid fa-check"></i> Historial y comprobante digital</li>
                            </ul>

                            <a className="btn btn-outline btn-block" href="/#explorar">Ver tarifas de parqueos</a>
                        </div>
                    </div>
                    <button className="plans-carousel-nav next" id="plan-next-btn" onClick={() => scroll(1)}
                        aria-label="Siguiente plan">
                        <i className="fa-solid fa-chevron-right"></i>
                    </button>
                </div>
            </div>
        </section>
    );
};
