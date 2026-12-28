import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { requireAdminUser } from '@/lib/admin-auth';

const BUCKETS = ['laundry-slips', 'laundry-cards', 'lost-found-images', 'report-images'] as const;
type BucketName = (typeof BUCKETS)[number];

interface StorageFileItem {
    path: string;
    name: string;
    size: number;
    created_at: string | null;
}

function getAdminSupabase() {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceRoleKey) {
        throw new Error('Server missing Supabase configuration.');
    }
    return createClient(supabaseUrl, serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
    });
}

async function listBucketFiles(
    supabaseAdmin: ReturnType<typeof getAdminSupabase>,
    bucket: BucketName
): Promise<StorageFileItem[]> {
    const files: StorageFileItem[] = [];
    const { data, error } = await supabaseAdmin.storage
        .from(bucket)
        .list('', { limit: 1000, sortBy: { column: 'created_at', order: 'desc' } });

    if (error || !data) return files;

    for (const item of data) {
        if (item.name === '.emptyFolderPlaceholder') continue;

        if (item.id && item.metadata) {
            const size = typeof (item.metadata as { size?: number }).size === 'number'
                ? (item.metadata as { size: number }).size
                : 0;
            files.push({
                path: item.name,
                name: item.name,
                size,
                created_at: item.created_at || null,
            });
        } else if (!item.id || item.metadata === null) {
            const { data: subData } = await supabaseAdmin.storage
                .from(bucket)
                .list(item.name, { limit: 1000, sortBy: { column: 'created_at', order: 'desc' } });

            if (subData) {
                for (const subItem of subData) {
                    if (subItem.name === '.emptyFolderPlaceholder' || !subItem.id) continue;
                    const size = typeof (subItem.metadata as { size?: number } | null)?.size === 'number'
                        ? (subItem.metadata as { size: number }).size
                        : 0;
                    files.push({
                        path: `${item.name}/${subItem.name}`,
                        name: `${item.name}/${subItem.name}`,
                        size,
                        created_at: subItem.created_at || null,
                    });
                }
            }
        }
    }
    return files;
}

export async function GET() {
    try {
        const { errorResponse } = await requireAdminUser();
        if (errorResponse) return errorResponse;

        const supabaseAdmin = getAdminSupabase();
        const entries = await Promise.all(
            BUCKETS.map(async (bucket) => {
                const files = await listBucketFiles(supabaseAdmin, bucket);
                const bytes = files.reduce((sum, f) => sum + f.size, 0);
                return [bucket, { count: files.length, bytes, files }] as const;
            })
        );

        const buckets = Object.fromEntries(entries);
        const totalFiles = entries.reduce((sum, [, b]) => sum + b.count, 0);
        const totalBytes = entries.reduce((sum, [, b]) => sum + b.bytes, 0);
        const usedMb = Number((totalBytes / (1024 * 1024)).toFixed(2));
        const usedPercent = Number(((usedMb / 1024) * 100).toFixed(2));

        return NextResponse.json({
            buckets,
            totalFiles,
            totalBytes,
            usedMb,
            usedPercent,
        });
    } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to inspect storage';
        return NextResponse.json({ error: message }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    try {
        const { user, errorResponse } = await requireAdminUser();
        if (errorResponse || !user) return errorResponse || NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

        const body = await req.json();
        const { action, bucket, paths } = body as {
            action?: 'purge_expired_slips' | 'delete_files';
            bucket?: BucketName;
            paths?: string[];
        };

        const supabaseAdmin = getAdminSupabase();

        if (action === 'purge_expired_slips') {
            const nowIso = new Date().toISOString();

            // 1. Delete expired slip rows & their files
            const { data: expiredSlips } = await supabaseAdmin
                .from('laundry_slips')
                .select('id, file_path')
                .lt('expires_at', nowIso);

            const expiredIds = (expiredSlips || []).map((s) => s.id).filter(Boolean);
            const expiredPaths = (expiredSlips || []).map((s) => s.file_path).filter(Boolean) as string[];

            if (expiredIds.length > 0) {
                await supabaseAdmin.from('laundry_slips').delete().in('id', expiredIds);
            }

            // 2. Also detect any orphaned files in laundry-slips not linked to active slips
            const { data: activeSlips } = await supabaseAdmin
                .from('laundry_slips')
                .select('file_path')
                .gt('expires_at', nowIso);

            const activePathSet = new Set((activeSlips || []).map((s) => s.file_path).filter(Boolean) as string[]);
            const bucketFiles = await listBucketFiles(supabaseAdmin, 'laundry-slips');
            const orphanPaths = bucketFiles
                .map((f) => f.path)
                .filter((p) => !activePathSet.has(p));

            const pathsToRemove = Array.from(new Set([...expiredPaths, ...orphanPaths]));
            if (pathsToRemove.length > 0) {
                await supabaseAdmin.storage.from('laundry-slips').remove(pathsToRemove);
            }

            await supabaseAdmin.from('activity_logs').insert({
                user_id: user.id,
                actor_name: user.email || 'Admin',
                event_type: 'storage_cleanup',
                description: `Purged ${expiredIds.length} expired slip record(s) and ${pathsToRemove.length} file(s) from laundry-slips.`,
                meta: { expiredIdsCount: expiredIds.length, removedFilesCount: pathsToRemove.length },
            });

            return NextResponse.json({
                success: true,
                removedFiles: pathsToRemove.length,
                removedDbRows: expiredIds.length,
            });
        }

        if (action === 'delete_files') {
            if (!bucket || !BUCKETS.includes(bucket) || !Array.isArray(paths) || paths.length === 0) {
                return NextResponse.json({ error: 'Invalid bucket or file paths.' }, { status: 400 });
            }

            const { error: removeErr } = await supabaseAdmin.storage.from(bucket).remove(paths);
            if (removeErr) throw removeErr;

            // Keep DB references clean
            if (bucket === 'laundry-slips') {
                await supabaseAdmin.from('laundry_slips').delete().in('file_path', paths);
            } else if (bucket === 'laundry-cards') {
                for (const p of paths) {
                    await supabaseAdmin
                        .from('laundry_assignments')
                        .update({ card_image_url: null })
                        .ilike('card_image_url', `%${p}%`);
                }
            }

            await supabaseAdmin.from('activity_logs').insert({
                user_id: user.id,
                actor_name: user.email || 'Admin',
                event_type: 'storage_cleanup',
                description: `Manually deleted ${paths.length} file(s) from ${bucket}.`,
                meta: { bucket, count: paths.length },
            });

            return NextResponse.json({ success: true, removedFiles: paths.length });
        }

        return NextResponse.json({ error: 'Invalid cleanup action.' }, { status: 400 });
    } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Storage cleanup failed';
        return NextResponse.json({ error: message }, { status: 500 });
    }
}