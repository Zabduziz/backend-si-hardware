'use strict';

/**
 * Sebelum approval menggate stok, addPraktikumData langsung menambahkan
 * historyDetail.jumlahRusak ke datalab-table meskipun status masih pending.
 * Migration ini mengembalikan efek stok tersebut untuk kegiatan yang masih
 * pending, supaya stok baru diterapkan saat admin approve.
 *
 * @type {import('sequelize-cli').Migration}
 */
module.exports = {
    async up(queryInterface) {
        await queryInterface.sequelize.query(`
            UPDATE "datalab-table" AS d
            SET "jumlahRusak" = GREATEST(d."jumlahRusak" - agg.total, 0),
                "updatedAt" = CURRENT_TIMESTAMP
            FROM (
                SELECT hd."idDataLab", SUM(hd."jumlahRusak") AS total
                FROM "historydetail-table" AS hd
                JOIN "historykegiatan-table" AS h ON h."idHistory" = hd."idHistory"
                WHERE h."status_approval" = 'pending'
                GROUP BY hd."idDataLab"
            ) AS agg
            WHERE d."idDataLab" = agg."idDataLab"
              AND agg.total > 0
        `)
    },

    async down(queryInterface) {
        // Kembalikan perilaku lama: pending tetap dihitung di stok.
        await queryInterface.sequelize.query(`
            UPDATE "datalab-table" AS d
            SET "jumlahRusak" = d."jumlahRusak" + agg.total,
                "updatedAt" = CURRENT_TIMESTAMP
            FROM (
                SELECT hd."idDataLab", SUM(hd."jumlahRusak") AS total
                FROM "historydetail-table" AS hd
                JOIN "historykegiatan-table" AS h ON h."idHistory" = hd."idHistory"
                WHERE h."status_approval" = 'pending'
                GROUP BY hd."idDataLab"
            ) AS agg
            WHERE d."idDataLab" = agg."idDataLab"
              AND agg.total > 0
        `)
    }
};
