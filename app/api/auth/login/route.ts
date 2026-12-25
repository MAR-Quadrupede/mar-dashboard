import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyPassword, signToken } from "@/lib/auth";
import { z } from "zod";

export const dynamic = "force-dynamic";

const loginSchema = z.object({
  username: z.string().min(1, "Username richiesto"),
  password: z.string().min(1, "Password richiesta")
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parse = loginSchema.safeParse(body);

    if (!parse.success) {
      return NextResponse.json({ message: "Dati non validi" }, { status: 400 });
    }

    const { username, password } = parse.data;

    // Accounts must be provisioned locally before login.
    const user = await prisma.user.findUnique({
      where: { username: username.trim() }
    });

    if (!user) {
      return NextResponse.json({ message: "Credenziali non valide" }, { status: 401 });
    }

    if (!(await verifyPassword(password, user.passwordHash))) {
      return NextResponse.json({ message: "Credenziali non valide" }, { status: 401 });
    }

    const token = signToken({
      id: user.id,
      username: user.username,
      isAdmin: user.isAdmin
    });

    return NextResponse.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        isAdmin: user.isAdmin
      }
    });
  } catch (error) {
    console.error("Login route error:", error);
    return NextResponse.json({ message: "Errore interno del server" }, { status: 500 });
  }
}
