import { AuthenticatedRequest } from '@/lib/withAuth';
import { getConfig, setConfig } from '@/utils/configEngine';
import prisma from '@/utils/database';
import { logAudit } from '@/utils/logs';
import { withPermissionCheck } from '@/utils/permissionsManager';
import type { NextApiResponse } from 'next';

type Data = {
  success: boolean;
  error?: string;
  announcement?: any;
};

async function handler(req: AuthenticatedRequest, res: NextApiResponse<Data>) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const workspaceId = parseInt(req.query.id as string);
  const userId = req.auth.userId;
  const { title, subtitle, sections } = req.body;

  if (!userId || !workspaceId) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }

  if (!title || !sections || !Array.isArray(sections)) {
    return res.status(400).json({
      success: false,
      error: 'Missing required fields: title and sections',
    });
  }

  try {
    const userInfo = await prisma.user.findUnique({
      where: { userid: BigInt(userId) },
      select: {
        username: true,
        picture: true,
      },
    });

    const before = await getConfig('stickyAnnouncement', workspaceId);
    const announcement = {
      title,
      subtitle: subtitle || null,
      sections,
      editorId: String(userId),
      editorUsername: userInfo?.username || null,
      editorPicture: userInfo?.picture || null,
      updatedAt: new Date().toISOString(),
    };

    await setConfig('stickyAnnouncement', announcement, workspaceId);

    await logAudit(
      workspaceId,
      userId,
      'update_announcement',
      JSON.stringify({ title, subtitle, sectionCount: sections.length, before }),
    );

    return res.status(200).json({
      success: true,
      announcement: {
        ...announcement,
        sections:
          typeof announcement.sections === 'string'
            ? JSON.parse(announcement.sections)
            : announcement.sections,
        isDefault: false,
      },
    });
  } catch (error) {
    console.error('Error updating announcement:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to update announcement',
    });
  }
}

export default withPermissionCheck(handler, 'edit_sticky_post');
