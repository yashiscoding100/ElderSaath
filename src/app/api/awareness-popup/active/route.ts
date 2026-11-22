import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"

export const dynamic = "force-dynamic"
export const revalidate = 0

export async function GET() {
  try {
    const session = await auth()
    if (!session || !session.user) {
      return NextResponse.json({ active: false, notice: null })
    }

    const userId = session.user.id
    const userRole = session.user.role

    const noticeRecord = await prisma.notice.findFirst({
      where: { title: "__SYSTEM_AWARENESS_POPUP__", isActive: true }
    })

    if (!noticeRecord) {
      return NextResponse.json({ active: false, notice: null })
    }

    try {
      const data = JSON.parse(noticeRecord.content) as {
        target?: string
        targetUserIds?: string[]
        targetUserId?: string
        elderId?: string
        title?: string
        message?: string
        noticeType?: "TEXT" | "VOICE" | "VIDEO"
        mediaUrl?: string
        triggerMode?: "IMMEDIATE" | "SCHEDULED_TIME" | "NEXT_OPEN"
        scheduledTime?: string
      }

      // Check if this notice targets this user
      const isTargeted =
        data.target === "ALL" ||
        data.target === "ALL_USERS" ||
        (data.target === "ALL_ELDERS" && userRole === "ELDER") ||
        (data.target === "ALL_CHILDREN" && userRole === "CHILD") ||
        (Array.isArray(data.targetUserIds) && data.targetUserIds.includes(userId)) ||
        data.targetUserId === userId ||
        data.elderId === userId

      if (!isTargeted) {
        return NextResponse.json({ active: false, notice: null })
      }

      return NextResponse.json({
        active: true,
        notice: {
          id: noticeRecord.id,
          title: data.title,
          message: data.message,
          noticeType: data.noticeType,
          mediaUrl: data.mediaUrl,
          triggerMode: data.triggerMode || "IMMEDIATE",
          scheduledTime: data.scheduledTime || "",
          updatedAt: noticeRecord.createdAt.toISOString()
        }
      })
    } catch {
      return NextResponse.json({ active: false, notice: null })
    }
  } catch (error) {
    console.error("[api/awareness-popup/active] Error:", error)
    return NextResponse.json({ active: false, notice: null })
  }
}
