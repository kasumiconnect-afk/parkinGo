export function validateEnvironment(values: Record<string, unknown>) {
  if(typeof values.JWT_SECRET!=='string'||values.JWT_SECRET.trim().length<32)throw new Error('JWT_SECRET debe estar configurado con al menos 32 caracteres.');
  return values;
}
