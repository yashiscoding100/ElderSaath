import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { sendPushNotification } from "@/lib/push"

export const dynamic = "force-dynamic"

export async function POST(req: Request) {
  try {
    const session = await auth()
    if (!session || session.user.role !== "ADMIN") {
      return NextResponse.json({ message: "Unauthorized - Admin access required" }, { status: 403 })
    }

    const body = (await req.json()) as {
      targetUserId?: string
      elderId?: string
      userId?: string
      title?: string
      message?: string
      noticeType?: "TEXT" | "VOICE" | "VIDEO"
      mediaUrl?: string
    }

    const title = typeof body.title === "string" && body.title.trim() ? body.title.trim() : "📢 General Awareness Notice"
    const message = typeof body.message === "string" && body.message.trim() ? body.message.trim() : "Important health and wellness notice."
    const noticeType = body.noticeType === "VIDEO" ? "VIDEO" : body.noticeType === "VOICE" ? "VOICE" : "TEXT"
    const mediaUrl = typeof body.mediaUrl === "string" ? body.mediaUrl.trim() : ""

    const target = body.targetUserId || body.userId || body.elderId || "ALL"

    let targetUserIds: string[] = []

    if (target === "ALL" || target === "ALL_USERS") {
      const allUsers = await prisma.user.findMany({
        where: { isBlocked: false },
        select: { id: true }
      })
      targetUserIds = allUsers.map((u) => u.id)
    } else if (target === "ALL_ELDERS") {
      const allElders = await prisma.user.findMany({
        where: { role: "ELDER", isBlocked: false },
        select: { id: true }
      })
      targetUserIds = allElders.map((e) => e.id)
    } else if (target === "ALL_CHILDREN" || target === "ALL_FAMILY") {
      const allChildren = await prisma.user.findMany({
        where: { role: "CHILD", isBlocked: false },
        select: { id: true }
      })
      targetUserIds = allChildren.map((c) => c.id)
    } else {
      // Individual user - can be ANY role (ELDER, CHILD, ADMIN, etc.)
      const user = await prisma.user.findUnique({
        where: { id: target },
        select: { id: true }
      })
      if (!user) {
        return NextResponse.json({ message: "Target user account not found" }, { status: 404 })
      }
      targetUserIds = [user.id]
    }

    if (targetUserIds.length === 0) {
      return NextResponse.json({ message: "No active user accounts found to receive popup" }, { status: 400 })
    }

    const pushPayload: Record<string, string> = {
      type: "POPUP_NOTICE",
      title,
      message,
      body: message,
      noticeType,
      mediaUrl,
      triggerNonce: String(Date.now())
    }

    const pushPromises = targetUserIds.map((userId) =>
      sendPushNotification(userId, {
        ...pushPayload,
        userId,
        elderId: userId
      })
    )

    await Promise.allSettled(pushPromises)

    return NextResponse.json({
      success: true,
      recipientsCount: targetUserIds.length,
      noticeType,
      title
    })
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Internal server error"
    console.error("[api/admin/awareness-popup] Error:", error)
    return NextResponse.json({ message: msg }, { status: 500 })
  }
}
