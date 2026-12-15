import { PARKINGO_CONTACT_EMAIL, PARKINGO_CONTACT_LINK } from '../../domain/contact';

export function ContactSection() {
  return <section className="section" id="contacto" aria-label="Contacto"><div className="container">
    <h2>Contacta con ParkinGo</h2><p>Consulta sobre el uso del sistema o el registro de tu parqueo.</p>
    <a className="btn btn-primary" href={PARKINGO_CONTACT_LINK}>Escribir a {PARKINGO_CONTACT_EMAIL}</a>
    <p>Se abrirá tu aplicación de correo para que revises y envíes el mensaje.</p>
  </div></section>;
}
