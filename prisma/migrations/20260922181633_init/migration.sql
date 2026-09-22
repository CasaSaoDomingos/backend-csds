-- CreateTable
CREATE TABLE `turmas` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nome` VARCHAR(191) NOT NULL,
    `periodo` ENUM('MANHA', 'TARDE') NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `criancas` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nome` VARCHAR(191) NOT NULL,
    `dataNascimento` DATETIME(3) NOT NULL,
    `ativo` BOOLEAN NOT NULL DEFAULT true,
    `turmaId` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `criancas_turmaId_idx`(`turmaId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `responsaveis` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nome` VARCHAR(191) NOT NULL,
    `telefone` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `criancas_responsaveis` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `parentesco` ENUM('MAE', 'PAI', 'AVO', 'AVOZINHA', 'TIO', 'TIA', 'RESPONSAVEL_LEGAL', 'OUTRO') NOT NULL,
    `criancaId` INTEGER NOT NULL,
    `responsavelId` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `criancas_responsaveis_responsavelId_idx`(`responsavelId`),
    UNIQUE INDEX `criancas_responsaveis_criancaId_responsavelId_key`(`criancaId`, `responsavelId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pesos` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `valorKg` DECIMAL(5, 2) NOT NULL,
    `data` DATETIME(3) NOT NULL,
    `criancaId` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `pesos_criancaId_data_idx`(`criancaId`, `data`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `presencas` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `data` DATETIME(3) NOT NULL,
    `presente` BOOLEAN NOT NULL,
    `criancaId` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `presencas_data_idx`(`data`),
    UNIQUE INDEX `presencas_criancaId_data_key`(`criancaId`, `data`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `comportamentos` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `data` DATETIME(3) NOT NULL,
    `observacao` TEXT NOT NULL,
    `criancaId` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `comportamentos_criancaId_data_idx`(`criancaId`, `data`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `atividades` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nome` VARCHAR(191) NOT NULL,
    `descricao` TEXT NULL,
    `data` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `participacoes_atividades` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `criancaId` INTEGER NOT NULL,
    `atividadeId` INTEGER NOT NULL,
    `presente` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `participacoes_atividades_atividadeId_idx`(`atividadeId`),
    UNIQUE INDEX `participacoes_atividades_criancaId_atividadeId_key`(`criancaId`, `atividadeId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `criancas` ADD CONSTRAINT `criancas_turmaId_fkey` FOREIGN KEY (`turmaId`) REFERENCES `turmas`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `criancas_responsaveis` ADD CONSTRAINT `criancas_responsaveis_criancaId_fkey` FOREIGN KEY (`criancaId`) REFERENCES `criancas`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `criancas_responsaveis` ADD CONSTRAINT `criancas_responsaveis_responsavelId_fkey` FOREIGN KEY (`responsavelId`) REFERENCES `responsaveis`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pesos` ADD CONSTRAINT `pesos_criancaId_fkey` FOREIGN KEY (`criancaId`) REFERENCES `criancas`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `presencas` ADD CONSTRAINT `presencas_criancaId_fkey` FOREIGN KEY (`criancaId`) REFERENCES `criancas`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `comportamentos` ADD CONSTRAINT `comportamentos_criancaId_fkey` FOREIGN KEY (`criancaId`) REFERENCES `criancas`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `participacoes_atividades` ADD CONSTRAINT `participacoes_atividades_criancaId_fkey` FOREIGN KEY (`criancaId`) REFERENCES `criancas`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `participacoes_atividades` ADD CONSTRAINT `participacoes_atividades_atividadeId_fkey` FOREIGN KEY (`atividadeId`) REFERENCES `atividades`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
