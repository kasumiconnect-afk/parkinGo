import { useState, type FormEvent } from 'react';
import { useTwoFactorManagement } from '../../application/useTwoFactor';
import { authErrorMessage } from '../../application/authErrorMessage';

export function TwoFactorSettingsPanel() {
  const { status, setup, enable, disable } = useTwoFactorManagement();
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [disabling, setDisabling] = useState(false);
  const [message, setMessage] = useState('');
  const [messageError, setMessageError] = useState(false);
  const busy = setup.isPending || enable.isPending || disable.isPending;
  async function prepare() {
    setMessage(''); setMessageError(false); setCode('');
    try { await setup.mutateAsync(); }
    catch (error: unknown) { setMessageError(true); setMessage(authErrorMessage(error, 'No se pudo preparar el segundo factor.')); }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !/^\d{6}$/.test(code)) return;
    setMessage('');
    try {
      if (disabling) { await disable.mutateAsync({ password, code }); setDisabling(false); setMessage('Segundo factor desactivado.'); }
      else { await enable.mutateAsync(code); setMessage('Segundo factor activado. Guarda el acceso a tu aplicación autenticadora.'); }
    } catch (error: unknown) { setMessage(authErrorMessage(error, 'No se pudo actualizar el segundo factor.')); }
    finally { setCode(''); setPassword(''); enable.reset(); disable.reset(); }
  }
  return <section aria-label="Seguridad de la cuenta" style={{ marginTop: 24, border: '1px solid #CBD5E1', borderRadius: 12, padding: 20, background: 'var(--bg-card, #fff)', maxWidth: 720 }}>
    <h2>Verificación en dos pasos</h2><p>Protege el inicio de sesión con los códigos de una aplicación autenticadora.</p>
    {status.isPending ? <p role="status">Consultando estado…</p> : status.isError ? <div role="alert">No se pudo consultar el estado. <button onClick={() => void status.refetch()}>Reintentar estado</button></div> : <>
      <p>Estado: <strong>{status.data ? 'Activado' : 'Desactivado'}</strong></p>
      {!status.data && !setup.data && <button className="btn btn-primary" disabled={busy} onClick={() => void prepare()}>Configurar segundo factor</button>}
      {status.data && !disabling && <button className="btn btn-outline" onClick={() => { setDisabling(true); setMessage(''); }}>Desactivar segundo factor</button>}
      {!status.data && setup.data && <div>
        <p>Escanea este QR con tu aplicación autenticadora y confirma con un código para activar la protección.</p>
        <img src={setup.data.qrCodeDataUrl} alt="QR para configurar la aplicación autenticadora" style={{ width: 220, maxWidth: '100%' }} />
        <details><summary>Introducir clave manualmente</summary><code style={{ overflowWrap: 'anywhere' }}>{setup.data.secret}</code></details>
        <p>Conserva esta clave en un lugar privado. No la compartas.</p>
      </div>}
      {(setup.data && !status.data || disabling) && <form onSubmit={event => void submit(event)} style={{ display: 'grid', gap: 12, marginTop: 16 }}>
        {disabling && <label>Contraseña actual<input className="form-control" aria-label="Contraseña actual para desactivar 2FA" type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} /></label>}
        <label>Código de autenticación<input className="form-control" aria-label="Código para configurar 2FA" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={event => setCode(event.target.value.replace(/\D/g, ''))} required /></label>
        <button className="btn btn-primary" type="submit" disabled={busy || !/^\d{6}$/.test(code) || disabling && !password}>{disabling ? 'Confirmar desactivación' : 'Confirmar activación'}</button>
        <button className="btn btn-outline" type="button" disabled={busy} onClick={() => { setup.reset(); setDisabling(false); setCode(''); setPassword(''); setMessage(''); }}>Cancelar configuración</button>
      </form>}
    </>}
    {message && <p role={messageError ? 'alert' : 'status'} style={{color:messageError ? '#B91C1C' : '#006D36'}}>{message}</p>}
  </section>;
}
