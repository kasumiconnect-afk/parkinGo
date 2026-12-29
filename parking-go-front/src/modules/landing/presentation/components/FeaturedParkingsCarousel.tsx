import { Link } from 'react-router';
import { FavoriteButton } from './FavoriteButton';
import { useState, useRef, useEffect } from 'react';
import type { Parking } from '../../domain/models/Parking';
import type { ParkingCatalogState } from '../../application/useParkingCatalog';
import { hasValidCoordinates, parkingDistanceKm } from '../../domain/models/ParkingFilters';
import { ParkingFiltersPanel } from './ParkingFiltersPanel';
import { rateLabels, dayLabels, currency, formatDistance } from './parkingPresentation';
import './PublicParkingCatalog.css';

function ParkingPhoto({ parking }: { parking: Parking }) {
    const [failedUrl, setFailedUrl] = useState<string | null>(null);
    if (!parking.imageUrl || failedUrl === parking.imageUrl) {
        return <div className="public-parking-photo-fallback"><i className="fa-solid fa-square-parking" aria-hidden="true"></i><span>Foto no disponible</span></div>;
    }
    return <img className="public-parking-photo" src={parking.imageUrl} alt={`Parqueo ${parking.name}`} loading="lazy" onError={() => setFailedUrl(parking.imageUrl)} />;
}

export function FeaturedParkingsCarousel({ catalog }: { catalog: ParkingCatalogState }) {
    const { parkings: filteredSpots, loading, error, refetch, filters, origin } = catalog;
    const category = filters.mode;
    const setCategory = (mode: typeof category) => catalog.setFilters(previous => ({ ...previous, mode }));
    const trackRef = useRef<HTMLDivElement | null>(null);
    const categoryTrackRef = useRef<HTMLDivElement | null>(null);

    // Drag to scroll logic for listing carousel
    const [isDragging, setIsDragging] = useState(false);
    const [isHovered, setIsHovered] = useState(false);
    const [isInViewport, setIsInViewport] = useState(false);
    const [startX, setStartX] = useState(0);
    const [scrollLeftState, setScrollLeftState] = useState(0);

    // Observe visibility so auto-scroll only runs when visible in viewport
    useEffect(() => {
        const el = trackRef.current;
        if (!el) return;

        const observer = new IntersectionObserver(
            (entries: IntersectionObserverEntry[]) => {
                const entry = entries[0];
                if (entry) {
                    setIsInViewport(entry.isIntersecting);
                }
            },
            { threshold: 0.2 }
        );

        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    // Auto scroll logic
    useEffect(() => {
        if (!isInViewport || isDragging || isHovered) return;

        const intervalId = setInterval(() => {
            if (trackRef.current) {
                const maxScrollLeft = trackRef.current.scrollWidth - trackRef.current.clientWidth;
                if (trackRef.current.scrollLeft >= maxScrollLeft - 10) {
                    trackRef.current.scrollBy({ left: -trackRef.current.scrollLeft, behavior: 'smooth' });
                } else {
                    trackRef.current.scrollBy({ left: 350, behavior: 'smooth' });
                }
            }
        }, 4000);
        return () => clearInterval(intervalId);
    }, [isInViewport, isDragging, isHovered, category]);

    const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
        if (!trackRef.current) return;
        setIsDragging(true);
        setStartX(e.pageX - trackRef.current.offsetLeft);
        setScrollLeftState(trackRef.current.scrollLeft);
    };

    const handleMouseEnter = () => setIsHovered(true);
    const handleMouseLeave = () => {
        setIsDragging(false);
        setIsHovered(false);
    };
    const handleMouseUp = () => setIsDragging(false);
    
    const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
        if (!isDragging || !trackRef.current) return;
        e.preventDefault();
        const x = e.pageX - trackRef.current.offsetLeft;
        const walk = (x - startX) * 2;
        trackRef.current.scrollLeft = scrollLeftState - walk;
    };

    // Category slider manual scroll
    const scrollCategoryLeft = () => {
        if (categoryTrackRef.current) categoryTrackRef.current.scrollBy({ left: -200, behavior: 'smooth' });
    };
    const scrollCategoryRight = () => {
        if (categoryTrackRef.current) categoryTrackRef.current.scrollBy({ left: 200, behavior: 'smooth' });
    };

    const scrollLeft = () => {
        if (trackRef.current) {
            trackRef.current.scrollBy({ left: -300, behavior: 'smooth' });
        }
    };

    const scrollRight = () => {
        if (trackRef.current) {
            trackRef.current.scrollBy({ left: 300, behavior: 'smooth' });
        }
    };

    return (
        <>
            <section className="category-bar-section reveal-up">
                <div className="container">
                    <div className="category-carousel-wrapper">
                        <button className="category-carousel-btn prev" onClick={scrollCategoryLeft} aria-label="Anterior categoría">
                            <i className="fa-solid fa-chevron-left"></i>
                        </button>
                        <div className="category-slider" ref={categoryTrackRef}>
                            <button aria-label="Todos" aria-pressed={category === 'all'} className={`category-pill ${category === 'all' ? 'active' : ''}`} onClick={() => setCategory('all')}>
                                <i className="fa-solid fa-border-all"></i>
                                <span>Todos</span>
                            </button>
                            <button aria-label="Por hora" aria-pressed={category === 'HORA'} className={`category-pill ${category === 'HORA' ? 'active' : ''}`} onClick={() => setCategory('HORA')}>
                                <i className="fa-solid fa-clock"></i>
                                <span>Por hora</span>
                            </button>
                            <button aria-label="Por día" aria-pressed={category === 'DIA'} className={`category-pill ${category === 'DIA' ? 'active' : ''}`} onClick={() => setCategory('DIA')}>
                                <i className="fa-solid fa-calendar-day"></i>
                                <span>Por día</span>
                            </button>
                            <button aria-label="Mensual" aria-pressed={category === 'MES'} className={`category-pill ${category === 'MES' ? 'active' : ''}`} onClick={() => setCategory('MES')}>
                                <i className="fa-solid fa-calendar-check"></i>
                                <span>Mensual</span>
                            </button>
                        </div>
                        <button className="category-carousel-btn next" onClick={scrollCategoryRight} aria-label="Siguiente categoría">
                            <i className="fa-solid fa-chevron-right"></i>
                        </button>
                    </div>
                </div>
            </section>

            <section className="section listing-grid-section" id="explorar" aria-label="Catálogo de parqueos" aria-busy={loading}>
                <div className="container">
                    <div className="grid-header-row reveal-up">
                        <div>
                            <h2 className="section-title-sm">Explora nuestros parqueos</h2>
                            <p className="section-subtext" aria-live="polite">{loading ? 'Consultando parqueos…' : error ? 'No se pudo actualizar el catálogo.' : `${filteredSpots.length} parqueos aprobados. La disponibilidad puede cambiar.`}</p>
                        </div>
                        <div className="carousel-header-controls">
                            <div className="cards-carousel-arrows">
                                <button className="carousel-control-btn prev" onClick={scrollLeft} aria-label="Parqueos anteriores" title="Anterior">
                                    <i className="fa-solid fa-chevron-left"></i>
                                </button>
                                <button className="carousel-control-btn next" onClick={scrollRight} aria-label="Siguientes parqueos" title="Siguiente">
                                    <i className="fa-solid fa-chevron-right"></i>
                                </button>
                            </div>
                            <div className="view-toggle-btns">
                                <button className="btn btn-outline btn-xs active"><i className="fa-solid fa-sliders"></i> Carrusel</button>
                                <a href="#mapa-envivo" className="btn btn-outline btn-xs"><i className="fa-solid fa-map-location-dot"></i> Ver mapa</a>
                            </div>
                        </div>
                    </div>

                    <ParkingFiltersPanel catalog={catalog} context="lista" />
                    {loading && <div className="public-catalog-message" role="status"><i className="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Cargando parqueos…</div>}
                    {!loading && error && <div className="public-catalog-message" role="alert"><p>No pudimos cargar los parqueos. Inténtalo de nuevo.</p><button className="btn btn-primary btn-xs" onClick={() => { void refetch(); }}>Reintentar</button></div>}
                    {!loading && !error && filteredSpots.length === 0 && <div className="public-catalog-message" role="status">{catalog.totalCount === 0 ? 'Aún no hay parqueos aprobados para mostrar. Vuelve a consultar más tarde.' : 'No hay parqueos que coincidan con los filtros. Cambia la búsqueda o limpia los filtros.'}</div>}
                    <div className="listing-carousel-wrapper">
                        <div 
                            className={`listing-cards-carousel ${isDragging ? 'dragging' : ''}`} 
                            ref={trackRef}
                            onMouseEnter={handleMouseEnter}
                            onMouseDown={handleMouseDown}
                            onMouseLeave={handleMouseLeave}
                            onMouseUp={handleMouseUp}
                            onMouseMove={handleMouseMove}
                        >
                            {!loading && !error && filteredSpots.map(spot => (
                                <article key={spot.id} className="listing-card" aria-label={spot.name}>
                                    <div className="card-image-wrap">
                                        <ParkingPhoto parking={spot} />
                                        <span className="card-badge-tag">Aprobado</span>
                                    </div>

                                    <div className="card-body">
                                        <div className="card-header-row">
                                            <h3 className="card-spot-title">{spot.name}</h3>
                                        </div>

                                        <div className="card-location-sub">
                                            <i className="fa-solid fa-location-dot" style={{color: 'var(--primary-light)'}}></i> {spot.address}
                                        </div>

                                        <div className="card-meta-chips">
                                            <span className="card-chip"><i className="fa-solid fa-square-check" style={{color: 'var(--primary-light)'}}></i> {spot.availableSpaces} de {spot.totalSpaces} plazas libres</span>
                                        </div>
                                        {origin && <p className="public-parking-note">{formatDistance(parkingDistanceKm(origin, spot))}</p>}
                                        {spot.schedules.length > 0 ? <details className="public-parking-hours"><summary>Ver horarios</summary><ul>{spot.schedules.map((schedule, i) => <li key={`${schedule.day}-${i}`}>{dayLabels[schedule.day] ?? schedule.day}: {schedule.opens}–{schedule.closes}</li>)}</ul></details> : <p className="public-parking-note">Horario por confirmar</p>}

                                        <button className="btn btn-outline btn-xs" disabled={!hasValidCoordinates(spot)} title={!hasValidCoordinates(spot) ? 'Ubicación por confirmar' : undefined} onClick={() => { catalog.selectParking(spot.id); document.getElementById('mapa-envivo')?.scrollIntoView({ behavior: 'smooth' }); }}>Ver en mapa</button>
                                        <Link className="btn btn-primary btn-xs" to={`/parqueos/${spot.id}`}>Ver detalle y reservar</Link>
                                        <FavoriteButton parkingId={spot.id} name={spot.name} />
                                        <div className="card-footer-row">
                                            <div className="card-price-block">
                                                {spot.rates.length > 0 ? spot.rates.filter(rate => category === 'all' || rate.mode === category).map((rate, i) => <span className={i === 0 ? 'price-primary' : 'price-secondary'} key={`${rate.mode}-${i}`}>Bs. {currency.format(rate.amount)} / {rateLabels[rate.mode]}</span>) : <span className="price-secondary">Tarifa por confirmar</span>}
                                            </div>
                                        </div>
                                    </div>
                                </article>
                            ))}
                        </div>
                    </div>
                </div>
            </section>
        </>
    );
}
