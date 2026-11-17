import { z } from 'zod'
import { newPasswordField } from '../../security/password-policy.js'

export const RegisterBodySchema = z.object({
  name: z.string().min(1, 'Nome é obrigatório'),
  email: z.string().email('Email inválido'),
  password: newPasswordField,
})

export const LoginBodySchema = z.object({
  email: z.string().email('Email inválido'),
  password: z.string().min(1, 'Senha é obrigatória'),
})

export const ForgotPasswordBodySchema = z.object({
  email: z.string().email('Email inválido'),
})

export const ResetPasswordBodySchema = z.object({
  token: z.string().min(20, 'Token inválido').max(200, 'Token inválido'),
  password: newPasswordField,
})

export const ChangePasswordBodySchema = z.object({
  currentPassword: z.string().min(1, 'Senha atual é obrigatória'),
  newPassword: newPasswordField,
})

export type RegisterBody = z.infer<typeof RegisterBodySchema>
export type LoginBody = z.infer<typeof LoginBodySchema>
