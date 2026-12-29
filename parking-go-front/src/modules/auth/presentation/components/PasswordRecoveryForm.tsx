import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import {
  useRequestPasswordReset,
  useResetPassword,
} from "../../application/usePasswordRecovery";
import { authErrorMessage } from "../../application/authErrorMessage";
import {
  reservationAuthPath,
  validParkingId,
} from "../../domain/reservationNavigation";

export function PasswordRecoveryForm({ reset }: { reset: boolean }) {
  const location = useLocation();
  const [params] = useSearchParams();
  const [token, setToken] = useState(
    () => new URLSearchParams(location.hash.slice(1)).get("token") ?? "",
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [validation, setValidation] = useState("");
  const [changed, setChanged] = useState(false);
  const request = useRequestPasswordReset();
  const change = useResetPassword();
  const parkingId = validParkingId(params.get("parkingId"));
  const loginUrl = parkingId
    ? reservationAuthPath(parkingId)
    : "/auth?mode=login";
  const forgotUrl = parkingId
    ? `/auth?mode=forgot-password&parkingId=${parkingId}`
    : "/auth?mode=forgot-password";
  useEffect(() => {
    // Quitar el secreto del historial y de la barra de dirección después de capturarlo en memoria.
    if (reset && location.hash)
      window.history.replaceState(
        window.history.state,
        "",
        location.pathname + location.search,
      );
  }, [reset, location.hash, location.pathname, location.search]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.isPending || change.isPending) return;
    setValidation("");
    if (reset) {
      if (password !== confirmation) {
        setValidation("Las contraseñas no coinciden.");
        return;
      }
      if (
        password.length < 8 ||
        new TextEncoder().encode(password).length > 72
      ) {
        setValidation("Usa al menos 8 caracteres y como máximo 72 bytes.");
        return;
      }
      try {
        await change.mutateAsync({ token, password });
        setChanged(true);
        setPassword("");
        setConfirmation("");
        setToken("");
        change.reset();
      } catch {
        /* El mensaje tipado de la mutación se muestra debajo. */
      }
    } else {
      try {
        await request.mutateAsync(email);
      } catch {
        /* El mensaje tipado se muestra debajo. */
      }
    }
  }
  const busy = request.isPending || change.isPending;
  const error =
    validation ||
    (reset
      ? change.isError &&
        authErrorMessage(
          change.error,
          "No se pudo cambiar la contraseña. Intenta solicitar otro enlace.",
        )
      : request.isError &&
        authErrorMessage(
          request.error,
          "No se pudo procesar la solicitud. Inténtalo de nuevo.",
        ));
  return (
    <div className="auth-form">
      {changed ? (
        <p role="status">
          Tu contraseña fue actualizada. Inicia sesión con la nueva contraseña.
          Si tienes segundo factor, seguirá siendo necesario.
        </p>
      ) : reset && !token ? (
        <div role="alert">
          <p>
            El enlace está incompleto o ya no está disponible. Solicita uno
            nuevo.
          </p>
          <Link to={forgotUrl}>Solicitar nuevo enlace</Link>
        </div>
      ) : (
        <form onSubmit={(event) => void submit(event)}>
          {reset ? (
            <>
              <p>
                Elige una contraseña diferente. El enlace vence en 15 minutos y
                solo permite un cambio.
              </p>
              <div className="form-group">
                <label className="form-label" htmlFor="recovery-password">
                  Nueva contraseña
                </label>
                <input
                  id="recovery-password"
                  className="form-control"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={72}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  disabled={busy}
                />
                <small>
                  Entre 8 y 72 caracteres; los símbolos y las tildes pueden
                  ocupar más de un byte.
                </small>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="recovery-confirmation">
                  Repetir nueva contraseña
                </label>
                <input
                  id="recovery-confirmation"
                  className="form-control"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={72}
                  required
                  value={confirmation}
                  onChange={(event) => setConfirmation(event.target.value)}
                  disabled={busy}
                />
              </div>
            </>
          ) : (
            <>
              <p>
                Escribe el correo de tu cuenta. Si está activa y verificada,
                recibirás un enlace temporal para cambiar la contraseña.
              </p>
              <div className="form-group">
                <label className="form-label" htmlFor="recovery-email">
                  Correo electrónico
                </label>
                <input
                  id="recovery-email"
                  className="form-control"
                  type="email"
                  autoComplete="email"
                  maxLength={254}
                  required
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    request.reset();
                  }}
                  disabled={busy}
                />
              </div>
              {request.isSuccess && <p role="status">{request.data.message}</p>}
            </>
          )}
          {error && (
            <p
              role="alert"
              style={{ color: "#991B1B", overflowWrap: "anywhere" }}
            >
              {error}
            </p>
          )}
          <button
            type="submit"
            className={`btn-auth-submit ${busy ? "loading" : ""}`}
            disabled={busy || (!reset && request.isSuccess)}
          >
            <span className="btn-text-content">
              {busy
                ? "Procesando…"
                : reset
                  ? "Guardar nueva contraseña"
                  : "Enviar enlace de recuperación"}
            </span>
          </button>
          {reset && (
            <p>
              <Link to={forgotUrl}>Solicitar nuevo enlace</Link>
            </p>
          )}
        </form>
      )}
      <p style={{ marginTop: 20 }}>
        <Link to={loginUrl}>Volver a iniciar sesión</Link>
      </p>
    </div>
  );
}
