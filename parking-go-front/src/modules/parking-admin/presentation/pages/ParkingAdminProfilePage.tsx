import { useSaveProfile } from "../../../auth/application/useSaveProfile";
// src/modules/parking-admin/presentation/pages/ParkingAdminProfilePage.tsx
import React from "react";
import { useAuthStore } from "../../../../store/useAuthStore";
import { SharedProfilePanel } from "../../../auth/presentation/components/SharedProfilePanel";
import { isHostRole } from "../../../auth/domain/roleRouting";

export const ParkingAdminProfilePage: React.FC = () => {
    const { user } = useAuthStore();
    const { saveProfile: handleUpdateProfile, isPending: isSavingProfile } =
        useSaveProfile();

    const isHost = isHostRole(user?.role);

    return (
        <div
            className="admin-page-content"
            style={{
                padding: "1.5rem",
                width: "100%",
                boxSizing: "border-box",
            }}
        >
            <SharedProfilePanel
                user={user}
                roleBadgeLabel={
                    isHost ? "ANFITRIÓN DE PARQUEO" : "ADMINISTRADOR DE PARQUEO"
                }
                roleIconClass={
                    isHost
                        ? "fa-solid fa-building"
                        : "fa-solid fa-square-parking"
                }
                subtitle={
                    isHost
                        ? "Configura y actualiza tus credenciales para la gestión y cobro de tus espacios de parqueo residenciales."
                        : "Configura y actualiza tus credenciales de contacto para notificaciones y gestión de parqueos."
                }
                onUpdateProfile={handleUpdateProfile}
                isUpdating={isSavingProfile}
            />
        </div>
    );
};

export default ParkingAdminProfilePage;
