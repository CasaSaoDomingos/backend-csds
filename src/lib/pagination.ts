import { AppError } from "../middlewares/error.middleware";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

const parsePositiveInt = (
  value: unknown,
  label: string,
  fallback: number,
): number => {
  if (value === undefined) return fallback;
  const n =
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : NaN;
  if (!Number.isSafeInteger(n) || n < 1) {
    throw new AppError(
      `O parâmetro '${label}' deve ser um inteiro maior que zero.`,
      400,
    );
  }
  return n;
};

// ?page=2&limit=20 -> { page, limit, skip, take }. limit acima do máximo é limitado.
export const parsePagination = (query: { page?: unknown; limit?: unknown }) => {
  const page = parsePositiveInt(query.page, "page", 1);
  const limit = Math.min(
    parsePositiveInt(query.limit, "limit", DEFAULT_LIMIT),
    MAX_LIMIT,
  );
  return { page, limit, skip: (page - 1) * limit, take: limit };
};

export const buildPage = <T>(
  data: T[],
  total: number,
  page: number,
  limit: number,
) => ({
  data,
  meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
});
