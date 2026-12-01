// Schemas Zod de validação dos corpos das rotas de autenticação
import { z } from 'zod'
import { newPasswordField } from '../../security/password-policy.js'

// Cadastro: nome, email e senha (com a política de senha)
export const RegisterBodySchema = z.object({
  name: z.string().min(1, 'Nome é obrigatório'),
  email: z.string().email('Email inválido'),
  password: newPasswordField,
})

// Login: email e senha (só exige que a senha não seja vazia)
export const LoginBodySchema = z.object({
  email: z.string().email('Email inválido'),
  password: z.string().min(1, 'Senha é obrigatória'),
})

// Esqueci a senha: só o email
export const ForgotPasswordBodySchema = z.object({
  email: z.string().email('Email inválido'),
})

// Redefinição: token do link (20 a 200 caracteres) e nova senha
export const ResetPasswordBodySchema = z.object({
  token: z.string().min(20, 'Token inválido').max(200, 'Token inválido'),
  password: newPasswordField,
})

// Troca de senha: senha atual e nova senha
export const ChangePasswordBodySchema = z.object({
  currentPassword: z.string().min(1, 'Senha atual é obrigatória'),
  newPassword: newPasswordField,
})

// Tipos TypeScript gerados a partir dos schemas
export type RegisterBody = z.infer<typeof RegisterBodySchema>
export type LoginBody = z.infer<typeof LoginBodySchema>
