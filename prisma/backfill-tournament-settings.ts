/**
 * Backfill TournamentSettings for Existing Tournaments
 * 
 * SAFE TO RUN MULTIPLE TIMES (Idempotent)
 * 
 * Purpose:
 * - Ensures every tournament has a TournamentSettings record
 * - Uses schema defaults for all values
 * - Skips tournaments that already have settings
 * 
 * Usage:
 * npx ts-node prisma/backfill-tournament-settings.ts
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function backfillTournamentSettings() {
    try {
        console.log('Starting TournamentSettings backfill...\n');

        // Query all tournaments
        const allTournaments = await prisma.tournament.findMany({
            select: {
                id: true,
                name: true,
                settings: {
                    select: {
                        id: true,
                    },
                },
            },
        });

        console.log(`Total tournaments found: ${allTournaments.length}`);

        // Filter tournaments without settings
        const tournamentsWithoutSettings = allTournaments.filter(
            (t: typeof allTournaments[number]) => !t.settings
        );

        console.log(`Tournaments missing settings: ${tournamentsWithoutSettings.length}\n`);

        if (tournamentsWithoutSettings.length === 0) {
            console.log('All tournaments already have settings. Nothing to do.');
            return {
                scanned: allTournaments.length,
                created: 0,
            };
        }

        // Bulk create missing settings
        const settingsToCreate = tournamentsWithoutSettings.map((tournament: typeof tournamentsWithoutSettings[number]) => ({
            tournamentId: tournament.id,
            dailyTransferLimit: 10000,
            initialClubBalance: 10000,
            maxSquadSize: 25,
            allowPlayerTrading: true,
        }));

        const result = await prisma.tournamentSettings.createMany({
            data: settingsToCreate,
            skipDuplicates: true, // Idempotency guarantee
        });

        console.log(`Created ${result.count} TournamentSettings records.\n`);

        // Verify all tournaments now have settings
        const verification = await prisma.tournament.count({
            where: {
                settings: null,
            },
        });

        if (verification === 0) {
            console.log('✅ Verification passed: All tournaments have settings.');
        } else {
            console.warn(`⚠️ Warning: ${verification} tournaments still missing settings.`);
        }

        return {
            scanned: allTournaments.length,
            created: result.count,
        };
    } catch (error) {
        console.error('Backfill failed:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

// Execute if run directly
if (require.main === module) {
    backfillTournamentSettings()
        .then((result) => {
            console.log('\n=== Backfill Complete ===');
            console.log(`Tournaments scanned: ${result.scanned}`);
            console.log(`Settings created: ${result.created}`);
            process.exit(0);
        })
        .catch((error) => {
            console.error('Fatal error:', error);
            process.exit(1);
        });
}

export { backfillTournamentSettings };
