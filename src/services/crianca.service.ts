import { Parentesco, Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { AppError } from "../middlewares/error.middleware";
import { AuthUser } from "../middlewares/auth.middleware";
import { buildPage, parsePagination } from "../lib/pagination";
import {
  parseBooleanQuery,
  parseStringQuery,
  validateBoolean,
  validateDateOnly,
  validateEnum,
  validateOptionalText,
  validateRequiredId,
  validateText,
} from "../lib/validators";
import { responsavelSelect } from "./responsavel.service";

const PARENTESCOS = Object.values(Parentesco);

export interface CreateCriancaData {
  nome: string;
  dataNascimento: string;
  consentimentoLgpd: boolean;
  turmaId?: string | null;
}

export interface UpdateCriancaData {
  nome?: string;
  dataNascimento?: string;
  ativo?: boolean;
}

export interface TransferirCriancaData {
  turmaId: string;
  motivo?: string | null;
}

export interface VinculoData {
  responsavelId?: string;
  parentesco?: string;
  principal?: boolean;
  contatoEmergencia?: boolean;
  autorizadoBuscar?: boolean;
}

export interface CriancaListQuery {
  q?: unknown;
  turmaId?: unknown;
  semTurma?: unknown;
  ativo?: unknown;
  page?: unknown;
  limit?: unknown;
}

const criancaListSelect = {
  id: true,
  nome: true,
  dataNascimento: true,
  ativo: true,
  turmaId: true,
  turma: { select: { id: true, nome: true } },
  createdAt: true,
} satisfies Prisma.CriancaSelect;

const vinculoSelect = {
  id: true,
  parentesco: true,
  principal: true,
  contatoEmergencia: true,
  autorizadoBuscar: true,
  createdAt: true,
  responsavel: { select: responsavelSelect },
} satisfies Prisma.CriancaResponsavelSelect;

const criancaDetailSelect = {
  ...criancaListSelect,
  consentimentoLgpd: true,
  consentimentoLgpdData: true,
  updatedAt: true,
  responsaveis: {
    select: vinculoSelect,
    orderBy: [{ principal: "desc" }, { createdAt: "asc" }],
  },
} satisfies Prisma.CriancaSelect;

const transferenciaSelect = {
  id: true,
  motivo: true,
  createdAt: true,
  deTurma: { select: { id: true, nome: true } },
  paraTurma: { select: { id: true, nome: true } },
  alteradoPor: { select: { id: true, nome: true } },
} satisfies Prisma.TransferenciaTurmaSelect;

const validateDataNascimento = (value: unknown): Date => {
  const date = validateDateOnly(value, "A data de nascimento");
  if (date.getTime() > Date.now()) {
    throw new AppError("A data de nascimento não pode ser no futuro.", 400);
  }
  if (date.getUTCFullYear() < 1900) {
    throw new AppError("A data de nascimento é inválida.", 400);
  }
  return date;
};

const assertTurmaAtiva = async (turmaId: string): Promise<void> => {
  const turma = await prisma.turma.findUnique({ where: { id: turmaId } });
  if (!turma) {
    throw new AppError("Turma não encontrada.", 404);
  }
  if (!turma.ativa) {
    throw new AppError("A turma está desativada.", 400);
  }
};

const assertCriancaExists = async (id: string) => {
  const crianca = await prisma.crianca.findUnique({ where: { id } });
  if (!crianca) {
    throw new AppError("Criança não encontrada.", 404);
  }
  return crianca;
};

export class CriancaService {
  public async getAllCriancas(query: CriancaListQuery = {}) {
    const { page, limit, skip, take } = parsePagination(query);
    const q = parseStringQuery(query.q, "q");
    const turmaId = parseStringQuery(query.turmaId, "turmaId");
    const semTurma = parseBooleanQuery(query.semTurma, "semTurma");
    const ativo = parseBooleanQuery(query.ativo, "ativo");

    if (turmaId && semTurma) {
      throw new AppError(
        "Use 'turmaId' ou 'semTurma', não os dois juntos.",
        400,
      );
    }

    const where: Prisma.CriancaWhereInput = {};
    if (q) where.nome = { contains: q, mode: "insensitive" };
    if (turmaId) where.turmaId = turmaId;
    if (semTurma) where.turmaId = null;
    if (ativo !== undefined) where.ativo = ativo;

    const [items, total] = await prisma.$transaction([
      prisma.crianca.findMany({
        where,
        select: criancaListSelect,
        orderBy: { nome: "asc" },
        skip,
        take,
      }),
      prisma.crianca.count({ where }),
    ]);

    return buildPage(items, total, page, limit);
  }

  public async getCriancaById(id: string) {
    const crianca = await prisma.crianca.findUnique({
      where: { id },
      select: criancaDetailSelect,
    });
    if (!crianca) {
      throw new AppError("Criança não encontrada.", 404);
    }
    return crianca;
  }

  public async createCrianca(data: CreateCriancaData) {
    const nome = validateText(data?.nome, "O nome", 2, 150);
    const dataNascimento = validateDataNascimento(data?.dataNascimento);

    // LGPD: o cadastro só acontece depois do consentimento dos responsáveis legais.
    if (data?.consentimentoLgpd !== true) {
      throw new AppError(
        "É necessário o consentimento LGPD dos responsáveis legais para cadastrar a criança.",
        400,
      );
    }

    let turmaId: string | null = null;
    if (data.turmaId !== undefined && data.turmaId !== null) {
      turmaId = validateRequiredId(data.turmaId, "turmaId");
      await assertTurmaAtiva(turmaId);
    }

    return prisma.crianca.create({
      data: {
        nome,
        dataNascimento,
        consentimentoLgpd: true,
        consentimentoLgpdData: new Date(),
        turmaId,
      },
      select: criancaDetailSelect,
    });
  }

  public async updateCrianca(
    id: string,
    data: UpdateCriancaData & { turmaId?: unknown },
  ) {
    await assertCriancaExists(id);

    // Trocar de turma tem rota própria para registrar o histórico.
    if (data?.turmaId !== undefined) {
      throw new AppError(
        "Para mudar a turma use a rota de transferência.",
        400,
      );
    }

    const payload: Prisma.CriancaUpdateInput = {};

    if (data?.nome !== undefined)
      payload.nome = validateText(data.nome, "O nome", 2, 150);
    if (data?.dataNascimento !== undefined)
      payload.dataNascimento = validateDataNascimento(data.dataNascimento);
    if (data?.ativo !== undefined)
      payload.ativo = validateBoolean(data.ativo, "ativo");

    return prisma.crianca.update({
      where: { id },
      data: payload,
      select: criancaDetailSelect,
    });
  }

  // Histórico de presenças/registros depende da criança: desativa em vez de apagar.
  public async deactivateCrianca(id: string) {
    await assertCriancaExists(id);

    await prisma.crianca.update({ where: { id }, data: { ativo: false } });
    return { message: "Criança desativada com sucesso." };
  }

  // Transferência de turma

  public async transferirCrianca(
    actor: AuthUser,
    id: string,
    data: TransferirCriancaData,
  ) {
    const crianca = await assertCriancaExists(id);

    if (!crianca.ativo) {
      throw new AppError(
        "Não é possível transferir uma criança desativada.",
        400,
      );
    }

    const turmaId = validateRequiredId(data?.turmaId, "turmaId");
    const motivo = validateOptionalText(data?.motivo, "O motivo", 500);

    if (crianca.turmaId === turmaId) {
      throw new AppError("A criança já pertence a esta turma.", 400);
    }
    await assertTurmaAtiva(turmaId);

    return prisma.$transaction(async (tx) => {
      await tx.crianca.update({ where: { id }, data: { turmaId } });

      return tx.transferenciaTurma.create({
        data: {
          criancaId: id,
          deTurmaId: crianca.turmaId,
          paraTurmaId: turmaId,
          motivo,
          alteradoPorId: actor.id,
        },
        select: transferenciaSelect,
      });
    });
  }

  public async getTransferencias(id: string) {
    await assertCriancaExists(id);

    return prisma.transferenciaTurma.findMany({
      where: { criancaId: id },
      select: transferenciaSelect,
      orderBy: { createdAt: "desc" },
    });
  }

  // Vínculos com responsáveis (sempre existe no máximo um "principal" por criança)

  public async addResponsavel(criancaId: string, data: VinculoData) {
    await assertCriancaExists(criancaId);

    const responsavelId = validateRequiredId(
      data?.responsavelId,
      "responsavelId",
    );
    const parentesco = validateEnum(
      data?.parentesco,
      PARENTESCOS,
      "parentesco",
    );

    if (
      !(await prisma.responsavel.findUnique({ where: { id: responsavelId } }))
    ) {
      throw new AppError("Responsável não encontrado.", 404);
    }

    const jaVinculado = await prisma.criancaResponsavel.findUnique({
      where: { criancaId_responsavelId: { criancaId, responsavelId } },
    });
    if (jaVinculado) {
      throw new AppError("Este responsável já está vinculado à criança.", 400);
    }

    const contatoEmergencia =
      data.contatoEmergencia === undefined
        ? false
        : validateBoolean(data.contatoEmergencia, "contatoEmergencia");
    const autorizadoBuscar =
      data.autorizadoBuscar === undefined
        ? true
        : validateBoolean(data.autorizadoBuscar, "autorizadoBuscar");

    // O primeiro responsável é sempre o principal.
    const totalVinculos = await prisma.criancaResponsavel.count({
      where: { criancaId },
    });
    const principal =
      totalVinculos === 0
        ? true
        : data.principal === undefined
          ? false
          : validateBoolean(data.principal, "principal");

    return prisma.$transaction(async (tx) => {
      if (principal) {
        await tx.criancaResponsavel.updateMany({
          where: { criancaId },
          data: { principal: false },
        });
      }

      return tx.criancaResponsavel.create({
        data: {
          criancaId,
          responsavelId,
          parentesco,
          principal,
          contatoEmergencia,
          autorizadoBuscar,
        },
        select: vinculoSelect,
      });
    });
  }

  public async updateVinculo(
    criancaId: string,
    responsavelId: string,
    data: VinculoData,
  ) {
    const vinculo = await prisma.criancaResponsavel.findUnique({
      where: { criancaId_responsavelId: { criancaId, responsavelId } },
    });
    if (!vinculo) {
      throw new AppError("Vínculo não encontrado.", 404);
    }

    const payload: Prisma.CriancaResponsavelUpdateInput = {};
    let tornarPrincipal = false;

    if (data?.parentesco !== undefined)
      payload.parentesco = validateEnum(
        data.parentesco,
        PARENTESCOS,
        "parentesco",
      );
    if (data?.contatoEmergencia !== undefined) {
      payload.contatoEmergencia = validateBoolean(
        data.contatoEmergencia,
        "contatoEmergencia",
      );
    }
    if (data?.autorizadoBuscar !== undefined) {
      payload.autorizadoBuscar = validateBoolean(
        data.autorizadoBuscar,
        "autorizadoBuscar",
      );
    }

    if (data?.principal !== undefined) {
      const principal = validateBoolean(data.principal, "principal");
      if (!principal && vinculo.principal) {
        throw new AppError(
          "Para trocar o contato principal, defina outro responsável como principal.",
          400,
        );
      }
      if (principal && !vinculo.principal) {
        tornarPrincipal = true;
        payload.principal = true;
      }
    }

    return prisma.$transaction(async (tx) => {
      if (tornarPrincipal) {
        await tx.criancaResponsavel.updateMany({
          where: { criancaId, id: { not: vinculo.id } },
          data: { principal: false },
        });
      }

      return tx.criancaResponsavel.update({
        where: { id: vinculo.id },
        data: payload,
        select: vinculoSelect,
      });
    });
  }

  public async removeResponsavel(criancaId: string, responsavelId: string) {
    const vinculo = await prisma.criancaResponsavel.findUnique({
      where: { criancaId_responsavelId: { criancaId, responsavelId } },
    });
    if (!vinculo) {
      throw new AppError("Vínculo não encontrado.", 404);
    }

    await prisma.$transaction(async (tx) => {
      await tx.criancaResponsavel.delete({ where: { id: vinculo.id } });

      // Se saiu o principal, o vínculo mais antigo que sobrar assume.
      if (vinculo.principal) {
        const proximo = await tx.criancaResponsavel.findFirst({
          where: { criancaId },
          orderBy: { createdAt: "asc" },
        });
        if (proximo) {
          await tx.criancaResponsavel.update({
            where: { id: proximo.id },
            data: { principal: true },
          });
        }
      }
    });

    return { message: "Vínculo removido com sucesso." };
  }
}
