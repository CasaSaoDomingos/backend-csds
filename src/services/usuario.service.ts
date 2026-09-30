import { PrismaClient } from "@prisma/client"
import { AppError } from "../middlewares/error.middleware";
import bcrypt from "bcrypt"


const prisma = new PrismaClient()

export interface CreateUserData {
    nome: string
    email: string
    senha: string
    role?: string
}

export interface UpdateUserData {
    nome?: string
    email?: string
    senha?: string
    role?: string
}

export class UserService {
    public async getAllUsers() {
        return await prisma.usuario.findMany({
            select: {
                id: true,
                nome: true,
                role: true,
                createdAt: true,
                updatedAt: true
            },
            orderBy: { createdAt: "desc" }
        })
    }

    public async getUserById(id: string) {
        const user = await prisma.usuario.findUnique({
            where: { id },
            select: {
                id: true,
                nome: true,
                role: true,
                createdAt: true,
                updatedAt: true
            }
        })

        if (!user) {
            throw new AppError("Usuário não encontrado", 404)
        }

        return
    }

    public async CreatedUser(data: CreateUserData) {
        if (!data.nome || data.nome.trim().length < 2) {
            throw new AppError("O nome deve ter pelo menos 2 caracteres.", 400)
        }

        if (!data.email || !data.email.includes("@")) {
            throw new AppError("É necessário um endereço de e-mail válido.", 400)
        }

        if (!data.senha || data.senha.length < 6) {
            throw new AppError("A senha deve conter pelo menos 6 caracteres.", 400)
        }

        const role = data.role === "ADMIN" ? "ADMIN" : data.role === "COORDENADOR" ? "COORDENADOR" : "PROFESSOR"

         const existingUser = await prisma.usuario.findUnique({
            where: {email: data.email}
         })

         if (existingUser) {
            throw new AppError("Já existe um usuário com este email.", 400)
         }

         const senhaHash = await bcrypt.hash(data.senha, 10)

         const createPayload: any = {
            nome: data.nome,
            email: data.email,
            senha: senhaHash,
            role: role
         }

         return await prisma.usuario.create({
            data: createPayload,
            select: {
                id: true,
                nome: true,
                email: true,
                role: true,
                createdAt: true,
                updatedAt: true
            }
         })
    }

    public async updateUser(userId: string, id:string, data: UpdateUserData) {
        if (userId !== id) {
            throw new AppError("Você não possui autorização para isto.", 403)
        }

        const userExists = await prisma.usuario.findUnique({
            where: { id }
        })

        if (!userExists) {
            throw new AppError("Usuário não encontrado", 404)
        }

        if (data.email && data.email !== userExists.email) {
            const emailTaken = await prisma.usuario.findUnique({
                where: { email: data.email }
            })

            if (emailTaken) {
                throw new AppError("Já existe um usuário com esse e-mail.", 400)
            }
        }

        const updatePayload: Record<string, any> = {}

        if (data.nome !== undefined) updatePayload.nome = data.nome
        if (data.email !== undefined) updatePayload.email = data.email
        if (data.role !== undefined) {
            updatePayload.role = data.role === "ADMIN" ? "ADMIN" : data.role === "COORDENADOR" ? "COORDENADOR" : "PROFESSOR"
        }

        if (data.senha) {
            if (data.senha.length < 6) {
                throw new AppError("A senha deve conter pelo menos 6 caracteres.", 400)
            }
            updatePayload.senha = await bcrypt.hash(data.senha, 10)
        }

        return await prisma.usuario.update({
            where: { id },
            data: updatePayload,
            select: {
                id: true,
                nome: true,
                email: true,
                role: true,
                createdAt: true,
                updatedAt: true
            }
        })
    }

    public async deleteUser(id: string) {
        const userExists = await prisma.usuario.findUnique({
            where: { id }
        })

        if (!userExists) {
            throw new AppError("Usuário não encontrado.", 404)
        }

        await prisma.usuario.delete({
            where: { id }
        })

        return {message: "Usuário deletado com sucesso."}
    }
}
