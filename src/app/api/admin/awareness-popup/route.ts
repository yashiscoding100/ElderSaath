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
      triggerTiming?: "IMMEDIATE" | "SCHEDULED_TIME" | "NEXT_OPEN"
      triggerMode?: "IMMEDIATE" | "SCHEDULED_TIME" | "NEXT_OPEN"
      scheduledTime?: string
    }

    const title = typeof body.title === "string" && body.title.trim() ? body.title.trim() : "📢 General Awareness Notice"
    const message = typeof body.message === "string" && body.message.trim() ? body.message.trim() : "Important health and wellness notice."
    const noticeType = body.noticeType === "VIDEO" ? "VIDEO" : body.noticeType === "VOICE" ? "VOICE" : "TEXT"
    const mediaUrl = typeof body.mediaUrl === "string" ? body.mediaUrl.trim() : ""
    const triggerTiming = (body.triggerTiming || body.triggerMode || "IMMEDIATE") as "IMMEDIATE" | "SCHEDULED_TIME" | "NEXT_OPEN"
    const scheduledTime = typeof body.scheduledTime === "string" ? body.scheduledTime.trim() : ""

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

    // Persist system awareness popup config so next-open or scheduled devices stay in sync
    const SYSTEM_AWARENESS_TITLE = "__SYSTEM_AWARENESS_POPUP__"
    const configPayload = JSON.stringify({
      target,
      targetUserIds,
      title,
      message,
      noticeType,
      mediaUrl,
      triggerMode: triggerTiming,
      triggerTiming,
      scheduledTime,
      active: true,
      updatedAt: new Date().toISOString()
    })

    const existingNotice = await prisma.notice.findFirst({
      where: { title: SYSTEM_AWARENESS_TITLE }
    })
    if (existingNotice) {
      await prisma.notice.update({
        where: { id: existingNotice.id },
        data: {
          content: configPayload,
          isActive: true
        }
      })
    } else {
      await prisma.notice.create({
        data: {
          title: SYSTEM_AWARENESS_TITLE,
          content: configPayload,
          isActive: true
        }
      })
    }

    const pushPayload: Record<string, string> = {
      type: "POPUP_NOTICE",
      title,
      message,
      body: message,
      noticeType,
      mediaUrl,
      triggerMode: triggerTiming,
      triggerTiming,
      scheduledTime,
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
      title,
      triggerTiming,
      scheduledTime
    })
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Internal server error"
    console.error("[api/admin/awareness-popup] Error:", error)
    return NextResponse.json({ message: msg }, { status: 500 })
  }
}
