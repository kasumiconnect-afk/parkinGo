import { describe, it, expect, vi } from 'vitest';
import { ServiceUnavailableException } from '@nestjs/common';
import { ResendOtpAuthAction } from './resend-otp-auth.action.js';
import { OtpUtil } from '../utils/otp.util.js';
describe('Reenvío OTP y entrega real',()=>{
 function setup(sent:boolean){
  const users={findByEmail:vi.fn().mockResolvedValue({id:'driver',email:'driver@example.com',firstName:'Driver',isVerified:false})};
  const tokens={findLatestByUserId:vi.fn().mockResolvedValue(null),deleteByUserId:vi.fn(),create:vi.fn()};
  const mail={sendOtpVerificationEmail:vi.fn().mockResolvedValue(sent)};
  type Dependencies=ConstructorParameters<typeof ResendOtpAuthAction>;
  return {action:new ResendOtpAuthAction(users as unknown as Dependencies[0],tokens as unknown as Dependencies[1],mail as unknown as Dependencies[2]),tokens,mail};
 }
 it('no anuncia éxito si el proveedor no aceptó el correo',async()=>{
  const {action,tokens}=setup(false);await expect(action.execute({email:'driver@example.com'})).rejects.toBeInstanceOf(ServiceUnavailableException);expect(tokens.create).toHaveBeenCalledOnce();
 });
 it('solo persiste el hash y mantiene el código en el mensaje enviado',async()=>{
  const {action,tokens,mail}=setup(true);await expect(action.execute({email:'driver@example.com'})).resolves.toMatchObject({success:true});
  const code=mail.sendOtpVerificationEmail.mock.calls[0][2] as string;expect(code).toMatch(/^\d{6}$/);expect(tokens.create.mock.calls[0][1]).toBe(OtpUtil.hashOtp(code));expect(tokens.create.mock.calls[0][1]).not.toBe(code);
 });
});
