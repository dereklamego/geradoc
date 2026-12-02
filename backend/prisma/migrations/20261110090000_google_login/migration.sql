-- Google sign-in: accounts created through Google have no local password.
ALTER TABLE "User" ALTER COLUMN "passwordHash" DROP NOT NULL;

-- Google account id ("sub" claim of the ID token).
ALTER TABLE "User" ADD COLUMN "googleId" TEXT;

CREATE UNIQUE INDEX "User_googleId_key" ON "User"("googleId");
