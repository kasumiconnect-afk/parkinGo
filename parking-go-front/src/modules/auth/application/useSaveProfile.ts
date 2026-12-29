import { useRef } from "react";
import { useAuthStore } from "../../../store/useAuthStore";
import { useUpdateUserProfileMutation } from "./useUserProfileMutation";
import { showToast } from "../../../core/utils/toastr";
import { feedbackError } from "../../../core/utils/feedbackError";
import type { UpdateUserProfilePayload } from "../domain/UserProfile";
export function useSaveProfile() {
  const mutation = useUpdateUserProfileMutation();
  const saving = useRef(false);
  async function saveProfile(payload: UpdateUserProfilePayload): Promise<void> {
    if (saving.current) return;
    saving.current = true;
    try {
      const id = useAuthStore.getState().user?.id;
      if (!id)
        throw new Error(
          "Tu sesión no está disponible. Inicia sesión nuevamente.",
        );
      await mutation.mutateAsync({ userId: id, payload });
      if (useAuthStore.getState().user?.id === id) {
        useAuthStore.getState().updateUserProfile(payload);
        showToast.success("Perfil guardado correctamente.", "Perfil");
      }
    } catch (error: unknown) {
      showToast.error(
        feedbackError(
          error,
          "No se pudo guardar el perfil. Conservamos los datos para que puedas reintentar.",
        ),
        "Perfil",
      );
      throw error;
    } finally {
      saving.current = false;
    }
  }
  return { saveProfile, isPending: mutation.isPending };
}
