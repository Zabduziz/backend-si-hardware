'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
    async up(queryInterface, Sequelize) {
        // 1. Tambah nullable dulu agar baris lama tidak melanggar NOT NULL.
        await queryInterface.addColumn('historykegiatan-table', 'pertemuan', {
            type: Sequelize.INTEGER,
            allowNull: true
        })

        await queryInterface.addColumn('historykegiatan-table', 'status_approval', {
            type: Sequelize.ENUM('pending', 'approved', 'rejected'),
            allowNull: false,
            defaultValue: 'pending'
        })

        // 2. Backfill data lama: kegiatan yang sudah tercatat dianggap sudah disetujui.
        await queryInterface.sequelize.query(
            `UPDATE "historykegiatan-table"
             SET "status_approval" = 'approved'`
        )
        await queryInterface.sequelize.query(
            `UPDATE "historykegiatan-table"
             SET "pertemuan" = 1
             WHERE "pertemuan" IS NULL`
        )

        // 3. Kunci NOT NULL setelah backfill.
        await queryInterface.changeColumn('historykegiatan-table', 'pertemuan', {
            type: Sequelize.INTEGER,
            allowNull: false
        })

        // 4. Batas 1-16 di level database (validasi aplikasi tetap ada).
        await queryInterface.sequelize.query(
            `ALTER TABLE "historykegiatan-table"
             ADD CONSTRAINT "historykegiatan_pertemuan_check"
             CHECK ("pertemuan" BETWEEN 1 AND 16)`
        )
    },

    async down(queryInterface, Sequelize) {
        await queryInterface.sequelize.query(
            `ALTER TABLE "historykegiatan-table"
             DROP CONSTRAINT IF EXISTS "historykegiatan_pertemuan_check"`
        )
        await queryInterface.removeColumn('historykegiatan-table', 'pertemuan')
        await queryInterface.removeColumn('historykegiatan-table', 'status_approval')
        await queryInterface.sequelize.query(
            `DROP TYPE IF EXISTS "enum_historykegiatan-table_status_approval"`
        )
    }
};
