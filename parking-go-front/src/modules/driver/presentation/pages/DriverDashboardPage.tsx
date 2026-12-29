import { QueryContent } from '../../../../core/query/QueryContent';
import { feedbackError } from '../../../../core/utils/feedbackError';
import { useSaveProfile } from '../../../auth/application/useSaveProfile';
import { showToast } from '../../../../core/utils/toastr';
// src/modules/driver/presentation/pages/DriverDashboardPage.tsx
import { useState, useMemo } from 'react';
import {
  useReservationEntry,
  canStartReservation,
} from '../../application/useReservationEntry';
import type { ParkingTag } from '../../domain/DriverParking';
import type {
  CreateBookingPayload,
  BoletaReserva,
} from '../../domain/DriverBooking';
import type { CreateVehiclePayload } from '../../domain/DriverVehicle';

import { useAuthStore } from '../../../../store/useAuthStore';
import {
  useDriverParkingsQuery,
  useDriverVehiclesQuery,
  useDriverActiveBookingQuery,
  useDriverBookingsHistoryQuery,
} from '../../application/useDriverQueries';
import { useDriverRealtimeSync } from '../../application/useDriverRealtimeSync';
import {
  useCreateBookingMutation,
  useCancelBookingMutation,
  useAddVehicleMutation,
  useSetDefaultVehicleMutation,
  useDeleteVehicleMutation,
} from '../../application/useDriverMutations';
import { useMisCalificacionesQuery } from '../../../calificaciones/application/useCalificacionesQuery';
import { useCrearCalificacionMutation } from '../../../calificaciones/application/useCalificacionesMutations';
import type { CrearCalificacionPayload } from '../../../calificaciones/domain/Calificacion';

import { DriverLayout } from '../layouts/DriverLayout';
import type { DriverViewKey } from '../layouts/DriverSidebar';
import { AirbnbSearchBar } from '../components/AirbnbSearchBar';
import { CategoriesBar } from '../components/CategoriesBar';
import { InteractiveGpsMap } from '../components/InteractiveGpsMap';
import { ParkingCardGrid } from '../components/ParkingCardGrid';
import { BookingModal } from '../components/BookingModal';
import { DriverFichaTecnicaCard } from '../components/DriverFichaTecnicaCard';
import { ActiveTicketCard } from '../components/ActiveTicketCard';
import { VehiclesManager } from '../components/VehiclesManager';
import { BookingHistoryTable } from '../components/BookingHistoryTable';
import { ServiceReviewPanel } from '../components/ServiceReviewPanel';
import { DriverProfilePanel } from '../components/DriverProfilePanel';
import { QrPaymentCheckoutModal } from '../components/QrPaymentCheckoutModal';

export const DriverDashboardPage = () => {
  const reservationEntry = useReservationEntry();
  // Vista activa en el portal del conductor
  const [activeView, setActiveView] = useState<DriverViewKey>('mapa-busqueda');

  // Estados de filtrado en la vista de búsqueda
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<ParkingTag>('all');
  const [showMap, setShowMap] = useState(true);
  const [selectedVehiclePlate, setSelectedVehiclePlate] = useState<string>('');
  const [selectedParkingBookingId, setSelectedParkingBookingId] = useState<
    string | null
  >(null);
  const [selectedParkingDetailsId, setSelectedParkingDetailsId] = useState<
    string | null
  >(null);
  const [selectedSpotForBooking, setSelectedSpotForBooking] = useState<
    string | null
  >(null);
  const [hoveredParkingId, setHoveredParkingId] = useState<string | null>(null);

  // Estado para Checkout QR (Patrón Estrategia - Pago Digital)
  const [pendingQrReserva, setPendingQrReserva] =
    useState<BoletaReserva | null>(null);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);

  // Feedback Toast Notifier

  // Auth Store para perfil del conductor
  const { user } = useAuthStore();

  // Consultas remotas con TanStack Query
  const parkingsQuery = useDriverParkingsQuery();
  const { data: parkings = [], isLoading: isLoadingParkings } = parkingsQuery;
  useDriverRealtimeSync(selectedParkingDetailsId ?? selectedParkingBookingId);
  const vehiclesQuery = useDriverVehiclesQuery();
  const { data: vehicles = [] } = vehiclesQuery;

  const selectedParkingForDetails = useMemo(
    () => parkings.find((p) => p.id === selectedParkingDetailsId) ?? null,
    [parkings, selectedParkingDetailsId],
  );

  const selectedParkingFromPanel = useMemo(
    () => parkings.find((p) => p.id === selectedParkingBookingId) ?? null,
    [parkings, selectedParkingBookingId],
  );
  const selectedParkingForBooking = reservationEntry.requested
    ? vehicles.length > 0
      ? reservationEntry.parking
      : null
    : selectedParkingFromPanel;
  const activeQuery = useDriverActiveBookingQuery();
  const { data: activeBooking = null } = activeQuery;
  const historyQuery = useDriverBookingsHistoryQuery();
  const { data: bookingsHistory = [] } = historyQuery;
  const reviewsQuery = useMisCalificacionesQuery();
  const { data: misCalificaciones = [] } = reviewsQuery;

  // Mutaciones remotas con TanStack Query
  const createBookingMutation = useCreateBookingMutation();
  const cancelBookingMutation = useCancelBookingMutation();
  const addVehicleMutation = useAddVehicleMutation();
  const setDefaultVehicleMutation = useSetDefaultVehicleMutation();
  const deleteVehicleMutation = useDeleteVehicleMutation();
  const crearCalificacionMutation = useCrearCalificacionMutation();
  const { saveProfile: handleUpdateProfile, isPending: isSavingProfile } =
    useSaveProfile();

  // Sincronizar placa seleccionada si está vacía
  const currentPlate =
    selectedVehiclePlate ||
    vehicles.find((v) => v.isDefault)?.plate ||
    vehicles[0]?.plate ||
    '';

  // Filtrado reactivo de parqueos
  const filteredParkings = useMemo(() => {
    return parkings.filter((p) => {
      const matchesQuery =
        !searchQuery.trim() ||
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.address.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.zone.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesCategory =
        activeCategory === 'all' ||
        p.tags.includes(activeCategory as 'ev' | 'cubierto' | 'seguridad');

      return matchesQuery && matchesCategory;
    });
  }, [parkings, searchQuery, activeCategory]);

  // Handlers
  const handleConfirmBooking = async (payload: CreateBookingPayload) => {
    try {
      if (reservationEntry.requested) {
        const fresh = await reservationEntry.refetch();
        const available = fresh.data;
        const requestedIds =
          payload.detallesEspacios?.map((space) => space.espacioId) ??
          (payload.espacioId ? [payload.espacioId] : []);
        if (
          fresh.error ||
          !available ||
          !canStartReservation(available) ||
          requestedIds.some(
            (id) =>
              !available.spaces?.some(
                (space) => space.id === id && space.status === 'DISPONIBLE',
              ),
          )
        ) {
          showToast.warning(
            'La disponibilidad cambió o no se pudo comprobar. Revisa las plazas e inténtalo nuevamente.',
            'Reservas y cuenta',
          );
          return;
        }
      }
      const created = await createBookingMutation.mutateAsync(payload);
      if (reservationEntry.requested) reservationEntry.close();
      setSelectedParkingBookingId(null);
      setSelectedSpotForBooking(null);

      if (payload.paymentMethod === 'QR' && created?.boletaOriginal) {
        setPendingQrReserva(created.boletaOriginal);
        setIsQrModalOpen(true);
      } else {
        showToast.success(
          '¡Reserva creada exitosamente! Tu ticket activo está listo para cobro en garita.',
          'Reservas y cuenta',
        );
        setActiveView('ticket-activo');
      }
    } catch (error) {
      console.error('Error al crear reserva:', error);
      showToast.error(
        feedbackError(error, 'No se pudo procesar la reserva'),
        'Reservas y cuenta',
      );
    }
  };

  const handleFinishBooking = async (bookingId: string) => {
    try {
      await cancelBookingMutation.mutateAsync(bookingId);
      showToast.success(
        'Reserva cancelada correctamente. Puedes consultarla en tu historial.',
        'Reservas y cuenta',
      );
      setActiveView('mis-reservas');
    } catch (error) {
      console.error('Error al cancelar reserva:', error);
      showToast.error(
        feedbackError(error, 'No se pudo cancelar la reserva'),
        'Reservas y cuenta',
      );
      throw error;
    }
  };

  const handleAddVehicle = async (payload: CreateVehiclePayload) => {
    try {
      await addVehicleMutation.mutateAsync(payload);
      showToast.success(
        `¡Vehículo ${payload.plate} registrado con éxito!`,
        'Reservas y cuenta',
      );
    } catch (error: unknown) {
      console.error('Error al registrar vehículo:', error);
      const errorMsg =
        error && typeof error === 'object' && 'response' in error
          ? (error as { response?: { data?: { message?: string } } }).response
              ?.data?.message || 'No se pudo registrar el vehículo'
          : 'No se pudo registrar el vehículo';
      showToast.error(feedbackError(error, errorMsg), 'Reservas y cuenta');
      throw error;
    }
  };

  const handleSetDefaultVehicle = async (vehicleId: string) => {
    try {
      await setDefaultVehicleMutation.mutateAsync(vehicleId);
      showToast.success(
        'Vehículo predeterminado actualizado.',
        'Reservas y cuenta',
      );
    } catch (error) {
      console.error('Error al actualizar vehículo:', error);
      showToast.error(
        feedbackError(
          error,
          'No se pudo actualizar el vehículo predeterminado',
        ),
        'Reservas y cuenta',
      );
    }
  };

  const handleDeleteVehicle = async (vehicleId: string) => {
    try {
      await deleteVehicleMutation.mutateAsync(vehicleId);
      showToast.success('Vehículo eliminado con éxito.', 'Reservas y cuenta');
    } catch (error) {
      console.error('Error al eliminar vehículo:', error);
      showToast.error(
        feedbackError(error, 'No se pudo eliminar el vehículo'),
        'Reservas y cuenta',
      );
    }
  };

  const handleCreateReview = async (payload: CrearCalificacionPayload) => {
    try {
      await crearCalificacionMutation.mutateAsync(payload);
      showToast.success(
        '¡Gracias por tu calificación! Reseña publicada con éxito.',
        'Reservas y cuenta',
      );
    } catch (error) {
      console.error('Error al publicar calificación:', error);
      showToast.error(
        feedbackError(error, 'No se pudo publicar la calificación.'),
        'Reservas y cuenta',
      );
      throw error;
    }
  };

  return (
    <DriverLayout
      activeView={activeView}
      onSelectView={setActiveView}
      hasActiveBooking={Boolean(
        activeBooking &&
        activeBooking.boletaOriginal?.estado !== 'COMPLETADA' &&
        activeBooking.boletaOriginal?.estado !== 'CANCELADA',
      )}
    >
      {reservationEntry.requested &&
        (reservationEntry.message ||
          (reservationEntry.parking && vehicles.length === 0)) && (
          <div
            role={reservationEntry.error ? 'alert' : 'status'}
            className="surface-card"
            style={{ marginBottom: '1rem', gap: '.7rem' }}
          >
            <p>
              {reservationEntry.message ||
                'Agrega un vehículo en Mis Vehículos para continuar con la reserva del parqueo seleccionado.'}
            </p>
            {reservationEntry.error && (
              <button
                onClick={() => {
                  void reservationEntry.refetch();
                }}
              >
                Reintentar disponibilidad
              </button>
            )}
            {reservationEntry.parking && vehicles.length === 0 && (
              <button onClick={() => setActiveView('mis-vehiculos')}>
                Ir a Mis Vehículos
              </button>
            )}
            <button onClick={reservationEntry.close}>
              Cancelar selección de la portada
            </button>
          </div>
        )}
      {/* Feedback Toast Notifier */}

      {/* VISTA 1: BUSCAR PARQUEOS (AIRBNB DISCOVERY & MAPA) */}
      {activeView === 'mapa-busqueda' &&
        (selectedParkingForDetails ? (
          <DriverFichaTecnicaCard
            parking={selectedParkingForDetails}
            onBack={() => setSelectedParkingDetailsId(null)}
            onProceedToBooking={(parking, selectedSpaceCode) => {
              setSelectedSpotForBooking(selectedSpaceCode || null);
              setSelectedParkingBookingId(parking.id);
            }}
          />
        ) : (
          <div>
            {/* Barra de Búsqueda Cápsula */}
            <div className="driver-stagger-1">
              <AirbnbSearchBar
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                vehicles={vehicles}
                selectedVehiclePlate={currentPlate}
                onSelectVehicle={setSelectedVehiclePlate}
                durationLabel="Se define al reservar"
                emptyVehiclesLabel={
                  vehiclesQuery.isPending
                    ? 'Consultando vehículos…'
                    : vehiclesQuery.isError
                      ? 'Vehículos no disponibles'
                      : undefined
                }
                onOpenDurationModal={() => {
                  showToast.info(
                    'Elige un parqueo y abre su reserva para definir la fecha, la modalidad y la duración.',
                    'Reservas',
                  );
                }}
              />
            </div>

            {(vehiclesQuery.isPending || vehiclesQuery.isError) && (
              <QueryContent
                label="tus vehículos"
                loading={vehiclesQuery.isPending}
                failed={vehiclesQuery.isError}
                onRetry={() => void vehiclesQuery.refetch()}
              />
            )}
            {/* Barra de Categorías */}
            <div className="driver-stagger-2">
              <CategoriesBar
                activeCategory={activeCategory}
                onSelectCategory={setActiveCategory}
                showMap={showMap}
                onToggleMap={() => setShowMap(!showMap)}
              />
            </div>

            <QueryContent
              label="los parqueos"
              loading={parkingsQuery.isPending}
              failed={parkingsQuery.isError}
              available={parkingsQuery.data !== undefined}
              onRetry={() => void parkingsQuery.refetch()}
            >
              {/* Mapa Interactivo */}
              {showMap && (
                <div className="driver-stagger-3">
                  <InteractiveGpsMap
                    parkings={filteredParkings}
                    onSelectParking={(parking) =>
                      setSelectedParkingBookingId(parking.id)
                    }
                    selectedParkingId={hoveredParkingId || undefined}
                  />
                </div>
              )}

              {/* Grilla de Parqueos */}
              <div className="driver-stagger-4">
                <ParkingCardGrid
                  parkings={filteredParkings}
                  isLoading={isLoadingParkings}
                  onReserveParking={(parking) =>
                    setSelectedParkingBookingId(parking.id)
                  }
                  onViewDetails={(parking) =>
                    setSelectedParkingDetailsId(parking.id)
                  }
                  selectedParkingId={hoveredParkingId || undefined}
                  onHoverParking={setHoveredParkingId}
                />
              </div>
            </QueryContent>
          </div>
        ))}

      {/* VISTA 2: TICKET & RESERVA ACTIVA */}
      {activeView === 'ticket-activo' && (
        <QueryContent
          label="tu ticket activo"
          loading={activeQuery.isPending}
          failed={activeQuery.isError}
          available={activeQuery.data !== undefined}
          onRetry={() => void activeQuery.refetch()}
        >
          <ActiveTicketCard
            booking={activeBooking}
            onFinishBooking={handleFinishBooking}
            onGoToSearch={() => setActiveView('mapa-busqueda')}
            onGoToReview={(parkingId) => {
              setSelectedParkingBookingId(parkingId);
              setActiveView('calificar');
            }}
            onGoToHistory={() => setActiveView('mis-reservas')}
            onPayWithQr={() => {
              if (activeBooking?.boletaOriginal) {
                setPendingQrReserva(activeBooking.boletaOriginal);
                setIsQrModalOpen(true);
              }
            }}
            isFinishing={cancelBookingMutation.isPending}
          />
        </QueryContent>
      )}

      {/* VISTA 3: MIS VEHÍCULOS */}
      {activeView === 'mis-vehiculos' && (
        <QueryContent
          label="tus vehículos"
          loading={vehiclesQuery.isPending}
          failed={vehiclesQuery.isError}
          available={vehiclesQuery.data !== undefined}
          onRetry={() => void vehiclesQuery.refetch()}
        >
          <VehiclesManager
            vehicles={vehicles}
            onAddVehicle={handleAddVehicle}
            onSetDefaultVehicle={handleSetDefaultVehicle}
            onDeleteVehicle={handleDeleteVehicle}
            isSubmitting={addVehicleMutation.isPending}
          />
        </QueryContent>
      )}

      {/* VISTA 4: HISTORIAL DE RESERVAS */}
      {activeView === 'mis-reservas' && (
        <QueryContent
          label="tu historial de reservas"
          loading={historyQuery.isPending}
          failed={historyQuery.isError}
          available={historyQuery.data !== undefined}
          onRetry={() => void historyQuery.refetch()}
        >
          <BookingHistoryTable bookings={bookingsHistory} />
        </QueryContent>
      )}

      {/* VISTA 5: CALIFICAR SERVICIO */}
      {activeView === 'calificar' && (
        <QueryContent
          label="tus calificaciones"
          loading={reviewsQuery.isPending}
          failed={reviewsQuery.isError}
          available={reviewsQuery.data !== undefined}
          onRetry={() => void reviewsQuery.refetch()}
        >
          <QueryContent
            label="los parqueos para calificar"
            loading={parkingsQuery.isPending}
            failed={parkingsQuery.isError}
            available={parkingsQuery.data !== undefined}
            onRetry={() => void parkingsQuery.refetch()}
          >
            <ServiceReviewPanel
              parkings={parkings}
              reviews={misCalificaciones}
              onSubmitReview={handleCreateReview}
              isSubmitting={crearCalificacionMutation.isPending}
            />
          </QueryContent>
        </QueryContent>
      )}

      {/* VISTA 6: MI PERFIL */}
      {activeView === 'mi-perfil' && (
        <DriverProfilePanel
          user={user}
          onUpdateProfile={handleUpdateProfile}
          isUpdating={isSavingProfile}
        />
      )}

      {selectedParkingForBooking &&
        (vehiclesQuery.isPending || vehiclesQuery.isError) && (
          <div>
            <QueryContent
              label="los vehículos para reservar"
              loading={vehiclesQuery.isPending}
              failed={vehiclesQuery.isError}
              onRetry={() => void vehiclesQuery.refetch()}
            />
            <button
              className="btn btn-secondary"
              onClick={() => {
                reservationEntry.close();
                setSelectedParkingBookingId(null);
              }}
            >
              Volver a la búsqueda
            </button>
          </div>
        )}
      {/* Modal de Reserva */}
      <BookingModal
        isOpen={
          Boolean(selectedParkingForBooking) &&
          !vehiclesQuery.isPending &&
          !vehiclesQuery.isError
        }
        parking={selectedParkingForBooking}
        vehicles={vehicles}
        selectedVehiclePlate={currentPlate}
        onClose={() => {
          if (reservationEntry.requested) reservationEntry.close();
          setSelectedParkingBookingId(null);
          setSelectedSpotForBooking(null);
        }}
        onConfirmBooking={handleConfirmBooking}
        isSubmitting={createBookingMutation.isPending}
        preselectedSpot={selectedSpotForBooking}
      />

      {/* QR bancario estático con confirmación manual del personal */}
      <QrPaymentCheckoutModal
        isOpen={isQrModalOpen}
        onClose={() => {
          setIsQrModalOpen(false);
          setPendingQrReserva(null);
          setActiveView('ticket-activo');
        }}
        reserva={pendingQrReserva}
      />
    </DriverLayout>
  );
};

export default DriverDashboardPage;
