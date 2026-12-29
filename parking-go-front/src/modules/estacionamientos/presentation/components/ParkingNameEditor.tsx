import { useState, type FormEvent } from "react";
import { useActualizarNombreMutation } from "../../application/useEstacionamientosMutations";
import { feedbackError } from "../../../../core/utils/feedbackError";
import { showToast } from "../../../../core/utils/toastr";
export function ParkingNameEditor({
  id,
  nombre,
  onSaved,
}: {
  id: string;
  nombre: string;
  onSaved: (nombre: string) => void;
}) {
  const mutation = useActualizarNombreMutation();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(nombre);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mutation.isPending) return;
    const clean = value.trim().replace(/\s+/gu, " ");
    if (clean.length < 3) {
      setError("Escribe un nombre de al menos 3 caracteres.");
      return;
    }
    try {
      const result = await mutation.mutateAsync({ id, nombre: clean });
      onSaved(result.nombre);
      setEditing(false);
      setError("");
      showToast.success("Nombre del parqueo actualizado.", "Parqueo");
    } catch (err: unknown) {
      const text = feedbackError(
        err,
        "No se pudo actualizar el nombre. Intenta nuevamente.",
      );
      setError(text);
      showToast.error(text, "Parqueo");
    }
  }
  if (!editing)
    return (
      <button
        type="button"
        className="btn btn-secondary"
        onClick={() => {
          setValue(nombre);
          setError("");
          setEditing(true);
        }}
      >
        Editar nombre
      </button>
    );
  return (
    <form
      onSubmit={submit}
      aria-label="Editar nombre del parqueo"
      style={{ width: "100%", maxWidth: 460, marginTop: 12 }}
    >
      <label htmlFor={`parking-name-${id}`}>Nombre del parqueo</label>
      <input
        id={`parking-name-${id}`}
        className="form-control"
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          setError("");
        }}
        disabled={mutation.isPending}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `parking-name-error-${id}` : undefined}
      />
      <p style={{ fontSize: ".78rem" }}>
        Elige un nombre que distinga tu parqueo. Se comprueban coincidencias al
        guardar, ignorando mayúsculas, acentos y espacios sobrantes.
      </p>
      {error && (
        <p id={`parking-name-error-${id}`} role="alert">
          {error}
        </p>
      )}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <button
          type="submit"
          className="btn btn-primary"
          disabled={mutation.isPending}
        >
          Guardar nombre
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={mutation.isPending}
          onClick={() => setEditing(false)}
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}
