/*
  Warnings:

  - A unique constraint covering the columns `[staffLodgeKey]` on the table `User` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE `user` ADD COLUMN `staffLodgeKey` VARCHAR(450) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `User_staffLodgeKey_key` ON `User`(`staffLodgeKey`);
