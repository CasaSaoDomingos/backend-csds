import { PrismaClient } from "@prisma/client"
import bcrypt from "bcrypt"
import jwt from "jsonwebtoken"
import { AppError } from "../middlewares/error.middleware"

const prisma = new PrismaClient()

export interface RegisterDTO {
    nome: string
    email: string
    senha: string
}

export interface LoginDTO {
    email: string
    senha: string
}

const userSelect = {
    id: true,
    nome: true,
    email: true,
    role: true,
    ativo: true,
    createdAt: true,
    updatedAt: true
}

export class AuthService {
    public async register(data: RegisterDTO) {
        if (!data.nome || data.nome.trim().length < 2) {
            throw new AppError("O nome deve ter pelo menos 2 caracteres.", 400)
        }

        if (!data.email || !data.email.includes("@")) {
            throw new AppError("É necessário um endereço de e-mail válido.", 400)
        }

        if (!data.senha || data.senha.length < 6) {
            throw new AppError("A senha deve conter pelo menos 6 caracteres.", 400)
        }

        const existingUser = await prisma.usuario.findUnique({
            where: { email: data.email }
        })

        if (existingUser) {
            throw new AppError("Já existe um usuário com este email.", 400)
        }

        const senhaHash = await bcrypt.hash(data.senha, 10)

        // Cadastro público sempre cria PROFESSOR. Para criar COORDENADOR/ADMIN,
        // use o UserService (rota protegida).
        return await prisma.usuario.create({
            data: {
                nome: data.nome,
                email: data.email,
                senhaHash,
                role: "PROFESSOR"
            },
            select: userSelect
        })
    }

    public async login(data: LoginDTO) {
        if (!data.email || !data.senha) {
            throw new AppError("E-mail e senha são obrigatórios.", 400)
        }

        const user = await prisma.usuario.findUnique({
            where: { email: data.email }
        })

        if (!user) {
            throw new AppError("E-mail ou senha inválidos.", 401)
        }

        const senhaValida = await bcrypt.compare(data.senha, user.senhaHash)

        if (!senhaValida) {
            throw new AppError("E-mail ou senha inválidos.", 401)
        }

        if (!user.ativo) {
            throw new AppError("Usuário desativado.", 403)
        }

        const jwtSecret = process.env.JWT_SECRET
        if (!jwtSecret) {
            throw new AppError("JWT_SECRET não configurado.", 500)
        }

        const token = jwt.sign(
            {
                id: user.id,
                email: user.email,
                role: user.role
            },
            jwtSecret,
            { expiresIn: "1d" }
        )

        const { senhaHash, ...userSemSenha } = user

        return {
            user: userSemSenha,
            token
        }
    }

    public async getProfile(userId: string) {
        const user = await prisma.usuario.findUnique({
            where: { id: userId },
            select: userSelect
        })

        if (!user) {
            throw new AppError("Perfil de usuário não encontrado.", 404)
        }

        return user
    }
}