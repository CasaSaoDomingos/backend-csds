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
    `periodo` ENUM('MANHA', 'TARDE') NOT NULL,
    `ativa` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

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
    `turmaId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `criancas_turmaId_idx`(`turmaId`),
    INDEX `criancas_nome_idx`(`nome`),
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
CREATE TABLE `atividades` (
    `id` VARCHAR(191) NOT NULL,
    `nome` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `descricao` TEXT NULL,
    `ativa` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `atividades_nome_key`(`nome`),
    UNIQUE INDEX `atividades_slug_key`(`slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `professores_atividades` (
    `id` VARCHAR(191) NOT NULL,
    `professorId` VARCHAR(191) NOT NULL,
    `atividadeId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `professores_atividades_atividadeId_idx`(`atividadeId`),
    UNIQUE INDEX `professores_atividades_professorId_atividadeId_key`(`professorId`, `atividadeId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `matriculas_atividades` (
    `id` VARCHAR(191) NOT NULL,
    `status` ENUM('ATIVA', 'PAUSADA', 'ENCERRADA') NOT NULL DEFAULT 'ATIVA',
    `inicioEm` DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `encerradaEm` DATE NULL,
    `criancaId` VARCHAR(191) NOT NULL,
    `atividadeId` VARCHAR(191) NOT NULL,
    `alteradoPorId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `matriculas_atividades_atividadeId_status_idx`(`atividadeId`, `status`),
    UNIQUE INDEX `matriculas_atividades_criancaId_atividadeId_key`(`criancaId`, `atividadeId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `presencas` (
    `id` VARCHAR(191) NOT NULL,
    `data` DATE NOT NULL,
    `presente` BOOLEAN NOT NULL,
    `criancaId` VARCHAR(191) NOT NULL,
    `atividadeId` VARCHAR(191) NOT NULL,
    `registradaPorId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `presencas_atividadeId_data_idx`(`atividadeId`, `data`),
    INDEX `presencas_data_idx`(`data`),
    UNIQUE INDEX `presencas_criancaId_atividadeId_data_key`(`criancaId`, `atividadeId`, `data`),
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
    `atividadeId` VARCHAR(191) NOT NULL,
    `professorId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `registros_aula_criancaId_data_idx`(`criancaId`, `data`),
    INDEX `registros_aula_atividadeId_data_idx`(`atividadeId`, `data`),
    INDEX `registros_aula_professorId_idx`(`professorId`),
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
ALTER TABLE `criancas` ADD CONSTRAINT `criancas_turmaId_fkey` FOREIGN KEY (`turmaId`) REFERENCES `turmas`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `criancas_responsaveis` ADD CONSTRAINT `criancas_responsaveis_criancaId_fkey` FOREIGN KEY (`criancaId`) REFERENCES `criancas`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `criancas_responsaveis` ADD CONSTRAINT `criancas_responsaveis_responsavelId_fkey` FOREIGN KEY (`responsavelId`) REFERENCES `responsaveis`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `professores_atividades` ADD CONSTRAINT `professores_atividades_professorId_fkey` FOREIGN KEY (`professorId`) REFERENCES `usuarios`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `professores_atividades` ADD CONSTRAINT `professores_atividades_atividadeId_fkey` FOREIGN KEY (`atividadeId`) REFERENCES `atividades`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `matriculas_atividades` ADD CONSTRAINT `matriculas_atividades_criancaId_fkey` FOREIGN KEY (`criancaId`) REFERENCES `criancas`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `matriculas_atividades` ADD CONSTRAINT `matriculas_atividades_atividadeId_fkey` FOREIGN KEY (`atividadeId`) REFERENCES `atividades`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `matriculas_atividades` ADD CONSTRAINT `matriculas_atividades_alteradoPorId_fkey` FOREIGN KEY (`alteradoPorId`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `presencas` ADD CONSTRAINT `presencas_criancaId_fkey` FOREIGN KEY (`criancaId`) REFERENCES `criancas`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `presencas` ADD CONSTRAINT `presencas_atividadeId_fkey` FOREIGN KEY (`atividadeId`) REFERENCES `atividades`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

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
ALTER TABLE `registros_aula` ADD CONSTRAINT `registros_aula_atividadeId_fkey` FOREIGN KEY (`atividadeId`) REFERENCES `atividades`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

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
