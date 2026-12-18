import nodemailer from "nodemailer"
import { env } from "./env"

export interface Email {
  para: string
  assunto: string
  texto: string
}

// Nos testes nada sai da máquina: as mensagens ficam nesta lista para conferência.
export const emailsDeTeste: Email[] = []

const transporte = env.smtp
  ? nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.porta,
      secure: env.smtp.seguro,
      auth: env.smtp.usuario ? { user: env.smtp.usuario, pass: env.smtp.senha } : undefined,
    })
  : null

// Sem SMTP (só fora de produção: env.ts recusa subir em produção sem ele), a mensagem
// aparece no terminal do servidor, para quem está desenvolvendo.
export const enviarEmail = async (email: Email): Promise<void> => {
  if (process.env.NODE_ENV === "test") {
    emailsDeTeste.push(email)
    return
  }
  if (!transporte || !env.smtp) {
    console.info(
      `[e-mail não enviado: SMTP não configurado]\nPara: ${email.para}\nAssunto: ${email.assunto}\n\n${email.texto}`,
    )
    return
  }
  await transporte.sendMail({ from: env.smtp.remetente, to: email.para, subject: email.assunto, text: email.texto })
}
