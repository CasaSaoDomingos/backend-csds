import { Router } from "express"
import authRoutes from "./auth.route"
import usuarioRoutes from "./usuario.route"
import turmaRoutes from "./turma.route"
import oficinaRoutes from "./oficina.route"
import responsavelRoutes from "./responsavel.route"
import criancaRoutes from "./crianca.route"
import matriculaRoutes from "./matricula.route"
import horarioRoutes from "./horario.route"
import diaNaoLetivoRoutes from "./dia-nao-letivo.route"
import sessaoRoutes from "./sessao.route"
import presencaRoutes from "./presenca.route"
import justificativaRoutes from "./justificativa.route"
import registroAulaRoutes from "./registro-aula.route"
import nutricaoRoutes from "./nutricao.route"
import relatorioRoutes from "./relatorio.route"
import dominioRoutes from "./dominio.route"
import auditoriaRoutes from "./auditoria.route"
import relatoRoutes from "./relatorio-comportamento.route"
import rankingRoutes from "./ranking.route"
import publicoRoutes from "./publico.route"
import configuracaoRoutes from "./configuracao.route"
import integracaoRoutes from "./integracao.route"

const router = Router()

router.use("/auth", authRoutes)
router.use("/usuarios", usuarioRoutes)
router.use("/turmas", turmaRoutes)
router.use("/oficinas", oficinaRoutes)
router.use("/responsaveis", responsavelRoutes)
router.use("/criancas", criancaRoutes)
router.use("/matriculas", matriculaRoutes)
router.use("/horarios", horarioRoutes)
router.use("/dias-nao-letivos", diaNaoLetivoRoutes)
router.use("/sessoes", sessaoRoutes)
router.use("/presencas", presencaRoutes)
router.use("/justificativas", justificativaRoutes)
router.use("/registros-aula", registroAulaRoutes)
router.use("/nutricao", nutricaoRoutes)
router.use("/relatorios", relatorioRoutes)
router.use("/dominios", dominioRoutes)
router.use("/auditoria", auditoriaRoutes)
router.use("/relatorios-comportamento", relatoRoutes)
router.use("/rankings", rankingRoutes)
router.use("/publico", publicoRoutes)
router.use("/configuracoes", configuracaoRoutes)
router.use("/integracao", integracaoRoutes)

export default router
