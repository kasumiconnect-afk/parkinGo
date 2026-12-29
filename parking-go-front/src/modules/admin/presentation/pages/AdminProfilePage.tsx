import { useSaveProfile } from "../../../auth/application/useSaveProfile";
// src/modules/admin/presentation/pages/AdminProfilePage.tsx
import React from "react";
import { TwoFactorSettingsPanel } from "../../../auth/presentation/components/TwoFactorSettingsPanel";
import { canManageTwoFactor } from "../../../auth/domain/TwoFactor";
import { useAuthStore } from "../../../../store/useAuthStore";
import { SharedProfilePanel } from "../../../auth/presentation/components/SharedProfilePanel";

export const AdminProfilePage: React.FC = () => {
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
                subtitle="Configura y actualiza tus credenciales de identidad de la administración general de ParkinGo."
                onUpdateProfile={handleUpdateProfile}
                isUpdating={isSavingProfile}
            />
            {canManageTwoFactor(user?.role) && (
                <TwoFactorSettingsPanel key={user?.id} />
            )}
        </div>
    );
};

export default AdminProfilePage;
