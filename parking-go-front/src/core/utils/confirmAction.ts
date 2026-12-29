import "../../assets/css/confirmation.css";
export interface ConfirmationOptions {
  message: string;
  title?: string;
  confirmLabel?: string;
  danger?: boolean;
  informational?: boolean;
}
let active = false;
export function confirmAction(
  input: string | ConfirmationOptions,
): Promise<boolean> {
  if (typeof document === "undefined" || active) return Promise.resolve(false);
  const options = typeof input === "string" ? { message: input } : input;
  active = true;
  return new Promise((resolve) => {
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const dialog = document.createElement("dialog");
    dialog.className = "parkingo-confirmation";
    dialog.setAttribute("role", options.informational ? "dialog" : "alertdialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-labelledby", "parkingo-confirm-title");
    dialog.setAttribute("aria-describedby", "parkingo-confirm-message");
    const title = document.createElement("h2");
    title.id = "parkingo-confirm-title";
    title.textContent = options.title ?? "Confirmar acción";
    const message = document.createElement("p");
    message.id = "parkingo-confirm-message";
    message.textContent = options.message;
    const footer = document.createElement("div");
    footer.className = "parkingo-confirmation-actions";
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "btn btn-secondary";
    cancel.textContent = "Volver";
    const confirm = document.createElement("button");
    confirm.type = "button";
    confirm.className =
      options.danger === false
        ? "btn btn-primary"
        : "btn parkingo-confirm-danger";
    confirm.textContent =
      options.confirmLabel ??
      (/elimin/i.test(options.message)
        ? "Eliminar"
        : /rechaz/i.test(options.message)
          ? "Rechazar"
          : /inhabilit/i.test(options.message)
            ? "Inhabilitar"
            : "Confirmar");
    let finished = false;
    const finish = (result: boolean) => {
      if (finished) return;
      finished = true;
      active = false;
      dialog.close();
      dialog.remove();
      previous?.focus();
      resolve(result);
    };
    cancel.onclick = () => finish(false);
    confirm.onclick = () => finish(true);
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      finish(false);
    });
    dialog.addEventListener("close", () => finish(false));
    if (!options.informational) footer.append(cancel);
    footer.append(confirm);
    dialog.append(title, message, footer);
    document.body.append(dialog);
    try {
      dialog.showModal();
      if (options.informational) confirm.focus(); else cancel.focus();
    } catch {
      finish(false);
    }
  });
}
