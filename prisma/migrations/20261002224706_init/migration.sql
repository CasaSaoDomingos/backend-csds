-- CreateTable
CREATE TABLE `usuarios` (
    `id` VARCHAR(191) NOT NULL,
    `nome` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `senhaHash` VARCHAR(191) NOT NULL,
    `role` VARCHAR(20) NOT NULL DEFAULT 'PROFESSOR',
    `ativo` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `usuarios_email_key`(`email`),
    INDEX `usuarios_role_idx`(`role`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `turmas` (
    `id` VARCHAR(191) NOT NULL,
    `nome` VARCHAR(191) NOT NULL,
    `ativa` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `turmas_nome_key`(`nome`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `criancas` (
    `id` VARCHAR(191) NOT NULL,
    `nome` VARCHAR(191) NOT NULL,
    `dataNascimento` DATE NOT NULL,
    `ativo` BOOLEAN NOT NULL DEFAULT true,
    `consentimentoLgpd` BOOLEAN NOT NULL DEFAULT false,
    `consentimentoLgpdData` DATETIME(3) NULL,
    `turmaId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `criancas_turmaId_idx`(`turmaId`),
    INDEX `criancas_nome_idx`(`nome`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `transferencias_turma` (
    `id` VARCHAR(191) NOT NULL,
    `motivo` TEXT NULL,
    `criancaId` VARCHAR(191) NOT NULL,
    `deTurmaId` VARCHAR(191) NULL,
    `paraTurmaId` VARCHAR(191) NULL,
    `alteradoPorId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `transferencias_turma_criancaId_createdAt_idx`(`criancaId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `responsaveis` (
    `id` VARCHAR(191) NOT NULL,
    `nome` VARCHAR(191) NOT NULL,
    `celular` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NULL,
    `endereco` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `responsaveis_nome_idx`(`nome`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `criancas_responsaveis` (
    `id` VARCHAR(191) NOT NULL,
    `parentesco` ENUM('MAE', 'PAI', 'AVO', 'AVOZINHA', 'TIO', 'TIA', 'RESPONSAVEL_LEGAL', 'OUTRO') NOT NULL,
    `principal` BOOLEAN NOT NULL DEFAULT false,
    `contatoEmergencia` BOOLEAN NOT NULL DEFAULT false,
    `autorizadoBuscar` BOOLEAN NOT NULL DEFAULT true,
    `criancaId` VARCHAR(191) NOT NULL,
    `responsavelId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `criancas_responsaveis_responsavelId_idx`(`responsavelId`),
    UNIQUE INDEX `criancas_responsaveis_criancaId_responsavelId_key`(`criancaId`, `responsavelId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `oficinas` (
    `id` VARCHAR(191) NOT NULL,
    `nome` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `descricao` TEXT NULL,
    `ativa` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `oficinas_nome_key`(`nome`),
    UNIQUE INDEX `oficinas_slug_key`(`slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `matriculas_oficinas` (
    `id` VARCHAR(191) NOT NULL,
    `status` ENUM('ATIVA', 'PAUSADA', 'ENCERRADA') NOT NULL DEFAULT 'ATIVA',
    `inicioEm` DATE NOT NULL DEFAULT (CURDATE()),
    `encerradaEm` DATE NULL,
    `criancaId` VARCHAR(191) NOT NULL,
    `oficinaId` VARCHAR(191) NOT NULL,
    `alteradoPorId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `matriculas_oficinas_oficinaId_status_idx`(`oficinaId`, `status`),
    UNIQUE INDEX `matriculas_oficinas_criancaId_oficinaId_key`(`criancaId`, `oficinaId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `horarios_recorrentes` (
    `id` VARCHAR(191) NOT NULL,
    `diaSemana` INTEGER NOT NULL,
    `horaInicio` VARCHAR(5) NOT NULL,
    `horaFim` VARCHAR(5) NOT NULL,
    `vigenteDe` DATE NOT NULL,
    `vigenteAte` DATE NULL,
    `ativo` BOOLEAN NOT NULL DEFAULT true,
    `oficinaId` VARCHAR(191) NOT NULL,
    `turmaId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `horarios_recorrentes_oficinaId_idx`(`oficinaId`),
    INDEX `horarios_recorrentes_turmaId_diaSemana_idx`(`turmaId`, `diaSemana`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `horarios_professores` (
    `id` VARCHAR(191) NOT NULL,
    `horarioId` VARCHAR(191) NOT NULL,
    `professorId` VARCHAR(191) NOT NULL,

    INDEX `horarios_professores_professorId_idx`(`professorId`),
    UNIQUE INDEX `horarios_professores_horarioId_professorId_key`(`horarioId`, `professorId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `dias_nao_letivos` (
    `id` VARCHAR(191) NOT NULL,
    `data` DATE NOT NULL,
    `descricao` VARCHAR(191) NOT NULL,
    `turmaId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `dias_nao_letivos_data_idx`(`data`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sessoes_oficina` (
    `id` VARCHAR(191) NOT NULL,
    `data` DATE NOT NULL,
    `horaInicio` VARCHAR(5) NOT NULL,
    `horaFim` VARCHAR(5) NOT NULL,
    `status` ENUM('AGENDADA', 'REALIZADA', 'CANCELADA') NOT NULL DEFAULT 'AGENDADA',
    `observacao` TEXT NULL,
    `oficinaId` VARCHAR(191) NOT NULL,
    `turmaId` VARCHAR(191) NOT NULL,
    `horarioRecorrenteId` VARCHAR(191) NULL,
    `criadaPorId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `sessoes_oficina_data_turmaId_idx`(`data`, `turmaId`),
    INDEX `sessoes_oficina_oficinaId_data_idx`(`oficinaId`, `data`),
    UNIQUE INDEX `sessoes_oficina_horarioRecorrenteId_data_key`(`horarioRecorrenteId`, `data`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sessoes_professores` (
    `id` VARCHAR(191) NOT NULL,
    `sessaoId` VARCHAR(191) NOT NULL,
    `professorId` VARCHAR(191) NOT NULL,

    INDEX `sessoes_professores_professorId_idx`(`professorId`),
    UNIQUE INDEX `sessoes_professores_sessaoId_professorId_key`(`sessaoId`, `professorId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `presencas` (
    `id` VARCHAR(191) NOT NULL,
    `status` ENUM('PENDENTE', 'PRESENTE', 'FALTOU') NOT NULL DEFAULT 'PENDENTE',
    `sessaoId` VARCHAR(191) NOT NULL,
    `criancaId` VARCHAR(191) NOT NULL,
    `registradaPorId` VARCHAR(191) NULL,
    `registradaEm` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `presencas_sessaoId_status_idx`(`sessaoId`, `status`),
    UNIQUE INDEX `presencas_criancaId_sessaoId_key`(`criancaId`, `sessaoId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `justificativas` (
    `id` VARCHAR(191) NOT NULL,
    `motivo` TEXT NOT NULL,
    `status` ENUM('PENDENTE', 'APROVADA', 'REJEITADA') NOT NULL DEFAULT 'PENDENTE',
    `presencaId` VARCHAR(191) NOT NULL,
    `registradaPorId` VARCHAR(191) NULL,
    `avaliadaPorId` VARCHAR(191) NULL,
    `avaliadaEm` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `justificativas_presencaId_key`(`presencaId`),
    INDEX `justificativas_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `registros_aula` (
    `id` VARCHAR(191) NOT NULL,
    `data` DATE NOT NULL,
    `nota` DECIMAL(3, 1) NULL,
    `observacao` TEXT NULL,
    `criancaId` VARCHAR(191) NOT NULL,
    `oficinaId` VARCHAR(191) NOT NULL,
    `sessaoId` VARCHAR(191) NULL,
    `professorId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `registros_aula_criancaId_data_idx`(`criancaId`, `data`),
    INDEX `registros_aula_oficinaId_data_idx`(`oficinaId`, `data`),
    INDEX `registros_aula_professorId_idx`(`professorId`),
    INDEX `registros_aula_sessaoId_idx`(`sessaoId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `registros_nutricionais` (
    `id` VARCHAR(191) NOT NULL,
    `data` DATE NOT NULL,
    `pesoKg` DECIMAL(5, 2) NOT NULL,
    `alturaM` DECIMAL(3, 2) NOT NULL,
    `criancaId` VARCHAR(191) NOT NULL,
    `registradoPorId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `registros_nutricionais_criancaId_data_idx`(`criancaId`, `data`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `alertas_nutricionais` (
    `id` VARCHAR(191) NOT NULL,
    `descricao` TEXT NOT NULL,
    `resolvido` BOOLEAN NOT NULL DEFAULT false,
    `resolvidoEm` DATETIME(3) NULL,
    `resolvidoPorId` VARCHAR(191) NULL,
    `criancaId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `alertas_nutricionais_criancaId_resolvido_idx`(`criancaId`, `resolvido`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `criancas` ADD CONSTRAINT `criancas_turmaId_fkey` FOREIGN KEY (`turmaId`) REFERENCES `turmas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `transferencias_turma` ADD CONSTRAINT `transferencias_turma_criancaId_fkey` FOREIGN KEY (`criancaId`) REFERENCES `criancas`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `transferencias_turma` ADD CONSTRAINT `transferencias_turma_deTurmaId_fkey` FOREIGN KEY (`deTurmaId`) REFERENCES `turmas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `transferencias_turma` ADD CONSTRAINT `transferencias_turma_paraTurmaId_fkey` FOREIGN KEY (`paraTurmaId`) REFERENCES `turmas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `transferencias_turma` ADD CONSTRAINT `transferencias_turma_alteradoPorId_fkey` FOREIGN KEY (`alteradoPorId`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `criancas_responsaveis` ADD CONSTRAINT `criancas_responsaveis_criancaId_fkey` FOREIGN KEY (`criancaId`) REFERENCES `criancas`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `criancas_responsaveis` ADD CONSTRAINT `criancas_responsaveis_responsavelId_fkey` FOREIGN KEY (`responsavelId`) REFERENCES `responsaveis`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `matriculas_oficinas` ADD CONSTRAINT `matriculas_oficinas_criancaId_fkey` FOREIGN KEY (`criancaId`) REFERENCES `criancas`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `matriculas_oficinas` ADD CONSTRAINT `matriculas_oficinas_oficinaId_fkey` FOREIGN KEY (`oficinaId`) REFERENCES `oficinas`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `matriculas_oficinas` ADD CONSTRAINT `matriculas_oficinas_alteradoPorId_fkey` FOREIGN KEY (`alteradoPorId`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `horarios_recorrentes` ADD CONSTRAINT `horarios_recorrentes_oficinaId_fkey` FOREIGN KEY (`oficinaId`) REFERENCES `oficinas`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `horarios_recorrentes` ADD CONSTRAINT `horarios_recorrentes_turmaId_fkey` FOREIGN KEY (`turmaId`) REFERENCES `turmas`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `horarios_professores` ADD CONSTRAINT `horarios_professores_horarioId_fkey` FOREIGN KEY (`horarioId`) REFERENCES `horarios_recorrentes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `horarios_professores` ADD CONSTRAINT `horarios_professores_professorId_fkey` FOREIGN KEY (`professorId`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `dias_nao_letivos` ADD CONSTRAINT `dias_nao_letivos_turmaId_fkey` FOREIGN KEY (`turmaId`) REFERENCES `turmas`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sessoes_oficina` ADD CONSTRAINT `sessoes_oficina_oficinaId_fkey` FOREIGN KEY (`oficinaId`) REFERENCES `oficinas`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sessoes_oficina` ADD CONSTRAINT `sessoes_oficina_turmaId_fkey` FOREIGN KEY (`turmaId`) REFERENCES `turmas`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sessoes_oficina` ADD CONSTRAINT `sessoes_oficina_horarioRecorrenteId_fkey` FOREIGN KEY (`horarioRecorrenteId`) REFERENCES `horarios_recorrentes`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sessoes_oficina` ADD CONSTRAINT `sessoes_oficina_criadaPorId_fkey` FOREIGN KEY (`criadaPorId`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sessoes_professores` ADD CONSTRAINT `sessoes_professores_sessaoId_fkey` FOREIGN KEY (`sessaoId`) REFERENCES `sessoes_oficina`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sessoes_professores` ADD CONSTRAINT `sessoes_professores_professorId_fkey` FOREIGN KEY (`professorId`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `presencas` ADD CONSTRAINT `presencas_sessaoId_fkey` FOREIGN KEY (`sessaoId`) REFERENCES `sessoes_oficina`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `presencas` ADD CONSTRAINT `presencas_criancaId_fkey` FOREIGN KEY (`criancaId`) REFERENCES `criancas`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `presencas` ADD CONSTRAINT `presencas_registradaPorId_fkey` FOREIGN KEY (`registradaPorId`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `justificativas` ADD CONSTRAINT `justificativas_presencaId_fkey` FOREIGN KEY (`presencaId`) REFERENCES `presencas`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `justificativas` ADD CONSTRAINT `justificativas_registradaPorId_fkey` FOREIGN KEY (`registradaPorId`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `justificativas` ADD CONSTRAINT `justificativas_avaliadaPorId_fkey` FOREIGN KEY (`avaliadaPorId`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `registros_aula` ADD CONSTRAINT `registros_aula_criancaId_fkey` FOREIGN KEY (`criancaId`) REFERENCES `criancas`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `registros_aula` ADD CONSTRAINT `registros_aula_oficinaId_fkey` FOREIGN KEY (`oficinaId`) REFERENCES `oficinas`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `registros_aula` ADD CONSTRAINT `registros_aula_sessaoId_fkey` FOREIGN KEY (`sessaoId`) REFERENCES `sessoes_oficina`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `registros_aula` ADD CONSTRAINT `registros_aula_professorId_fkey` FOREIGN KEY (`professorId`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `registros_nutricionais` ADD CONSTRAINT `registros_nutricionais_criancaId_fkey` FOREIGN KEY (`criancaId`) REFERENCES `criancas`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `registros_nutricionais` ADD CONSTRAINT `registros_nutricionais_registradoPorId_fkey` FOREIGN KEY (`registradoPorId`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `alertas_nutricionais` ADD CONSTRAINT `alertas_nutricionais_resolvidoPorId_fkey` FOREIGN KEY (`resolvidoPorId`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `alertas_nutricionais` ADD CONSTRAINT `alertas_nutricionais_criancaId_fkey` FOREIGN KEY (`criancaId`) REFERENCES `criancas`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
