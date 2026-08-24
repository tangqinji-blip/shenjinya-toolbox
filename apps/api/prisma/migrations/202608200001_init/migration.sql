-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "FileKind" AS ENUM ('PDF', 'DOCX', 'JPEG', 'PNG', 'WEBP');

-- CreateEnum
CREATE TYPE "FilePurpose" AS ENUM ('SOURCE', 'OUTPUT', 'AVATAR');

-- CreateEnum
CREATE TYPE "StoredFileStatus" AS ENUM ('READY', 'DELETED');

-- CreateEnum
CREATE TYPE "ConversionType" AS ENUM ('PDF_TO_WORD', 'WORD_TO_PDF', 'PDF_TO_IMAGES', 'IMAGES_TO_PDF');

-- CreateEnum
CREATE TYPE "ConversionStatus" AS ENUM ('QUEUED', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'EXPIRED');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "unionId" VARCHAR(128),
    "miniProgramOpenId" VARCHAR(128),
    "appWechatOpenId" VARCHAR(128),
    "nickname" VARCHAR(32) NOT NULL,
    "avatarUrl" VARCHAR(2048),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Note" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "title" VARCHAR(120) NOT NULL DEFAULT '',
    "content" TEXT NOT NULL DEFAULT '',
    "isPinned" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Note_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoredFile" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "objectKey" VARCHAR(1024) NOT NULL,
    "originalName" VARCHAR(255) NOT NULL,
    "kind" "FileKind" NOT NULL,
    "mimeType" VARCHAR(128) NOT NULL,
    "size" BIGINT NOT NULL,
    "sha256" VARCHAR(64),
    "purpose" "FilePurpose" NOT NULL,
    "status" "StoredFileStatus" NOT NULL DEFAULT 'READY',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "outputJobId" UUID,

    CONSTRAINT "StoredFile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConversionJob" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "type" "ConversionType" NOT NULL,
    "status" "ConversionStatus" NOT NULL DEFAULT 'QUEUED',
    "progress" INTEGER NOT NULL DEFAULT 0,
    "errorCode" VARCHAR(64),
    "errorMessage" VARCHAR(500),
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConversionJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConversionInput" (
    "jobId" UUID NOT NULL,
    "fileId" UUID NOT NULL,
    "sortOrder" INTEGER NOT NULL,

    CONSTRAINT "ConversionInput_pkey" PRIMARY KEY ("jobId", "fileId")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_unionId_key" ON "User"("unionId");
CREATE UNIQUE INDEX "User_miniProgramOpenId_key" ON "User"("miniProgramOpenId");
CREATE UNIQUE INDEX "User_appWechatOpenId_key" ON "User"("appWechatOpenId");
CREATE INDEX "Note_userId_deletedAt_isPinned_updatedAt_id_idx" ON "Note"("userId", "deletedAt", "isPinned", "updatedAt", "id");
CREATE UNIQUE INDEX "StoredFile_objectKey_key" ON "StoredFile"("objectKey");
CREATE INDEX "StoredFile_userId_status_expiresAt_idx" ON "StoredFile"("userId", "status", "expiresAt");
CREATE INDEX "StoredFile_outputJobId_idx" ON "StoredFile"("outputJobId");
CREATE INDEX "ConversionJob_userId_createdAt_id_idx" ON "ConversionJob"("userId", "createdAt", "id");
CREATE INDEX "ConversionJob_status_createdAt_idx" ON "ConversionJob"("status", "createdAt");
CREATE INDEX "ConversionJob_expiresAt_idx" ON "ConversionJob"("expiresAt");
CREATE INDEX "ConversionInput_fileId_idx" ON "ConversionInput"("fileId");
CREATE UNIQUE INDEX "ConversionInput_jobId_sortOrder_key" ON "ConversionInput"("jobId", "sortOrder");

-- AddForeignKey
ALTER TABLE "Note" ADD CONSTRAINT "Note_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StoredFile" ADD CONSTRAINT "StoredFile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StoredFile" ADD CONSTRAINT "StoredFile_outputJobId_fkey" FOREIGN KEY ("outputJobId") REFERENCES "ConversionJob"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ConversionJob" ADD CONSTRAINT "ConversionJob_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ConversionInput" ADD CONSTRAINT "ConversionInput_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "ConversionJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ConversionInput" ADD CONSTRAINT "ConversionInput_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "StoredFile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
