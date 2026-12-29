import { useSaveProfile } from "../../../auth/application/useSaveProfile";
// src/modules/parking-operator/presentation/pages/ParkingOperatorProfilePage.tsx
import React from "react";
import { useAuthStore } from "../../../../store/useAuthStore";
import { SharedProfilePanel } from "../../../auth/presentation/components/SharedProfilePanel";

export const ParkingOperatorProfilePage: React.FC = () => {
    const { user } = useAuthStore();
    const { saveProfile: handleUpdateProfile, isPending: isSavingProfile } =
        useSaveProfile();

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
                roleBadgeLabel="OPERADOR DE PARQUEO"
                roleIconClass="fa-solid fa-id-badge"
                subtitle="Gestiona y mantén actualizada tu información de contacto personal en caseta de operaciones."
                onUpdateProfile={handleUpdateProfile}
                isUpdating={isSavingProfile}
            />
        </div>
    );
};

export default ParkingOperatorProfilePage;
