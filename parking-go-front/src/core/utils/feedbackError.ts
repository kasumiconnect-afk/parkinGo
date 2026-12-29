import axios from "axios";
export function feedbackError(
  error: unknown,
  fallback = "No se pudo completar la operación.",
): string {
  if (typeof fallback !== "string" || !fallback.trim())
    fallback = "No se pudo completar la operación.";
  if (
    /Request failed with status code|Network Error|timeout of .* exceeded/i.test(
      fallback,
    )
  )
    fallback =
      "No se pudo completar la operación. Revisa los datos e inténtalo nuevamente.";
  if (axios.isAxiosError(error)) {
    if (!error.response)
      return "No se pudo confirmar la operación. Verifica tu conexión y consulta el estado antes de repetirla.";
    if (error.response.status >= 500) return fallback;
    const body: unknown = error.response.data;
    if (body && typeof body === "object" && "message" in body) {
      const message: unknown = body.message;
      if (typeof message === "string" && message.trim()) return message;
      if (Array.isArray(message)) {
        const messages = message.filter(
          (item): item is string => typeof item === "string",
        );
        if (messages.length) return messages.join(" ");
      }
    }
    return fallback;
  }
  return error instanceof Error && error.message ? error.message : fallback;
}
