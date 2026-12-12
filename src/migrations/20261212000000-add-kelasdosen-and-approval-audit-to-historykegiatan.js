'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
    async up(queryInterface, Sequelize) {
        // Kolom nullable agar baris lama tidak melanggar. Data lama = arsip (cutover).
        await queryInterface.addColumn('historykegiatan-table', 'idKelasDosen', {
            type: Sequelize.INTEGER,
            allowNull: true,
            references: {
                model: 'kelasdosen-table',
                key: 'idKelasDosen'
            },
            onDelete: 'RESTRICT',
            onUpdate: 'CASCADE'
        })

        await queryInterface.addColumn('historykegiatan-table', 'approvedBy', {
            type: Sequelize.STRING,
            allowNull: true,
            references: {
                model: 'user-table',
                key: 'idUser'
            },
            onDelete: 'SET NULL',
            onUpdate: 'CASCADE'
        })

        await queryInterface.addColumn('historykegiatan-table', 'approvedAt', {
            type: Sequelize.DATE,
            allowNull: true
        })

        // Anti double-BAP: satu asisten hanya boleh punya satu laporan approved
        // per kelas-dosen per pertemuan. Laporan pending/rejected bebas (bisa dilaporkan ulang).
        await queryInterface.addIndex(
            'historykegiatan-table',
            ['idUser', 'idKelasDosen', 'pertemuan'],
            {
                unique: true,
                name: 'history_bap_unique',
                where: { status_approval: 'approved' }
            }
        )

        // Index untuk query rekap BAP per periode.
        await queryInterface.addIndex(
            'historykegiatan-table',
            ['idKelasDosen', 'pertemuan'],
            {
                name: 'history_bap_period_idx',
                where: { status_approval: 'approved' }
            }
        )
    },

    async down(queryInterface) {
        await queryInterface.removeIndex('historykegiatan-table', 'history_bap_period_idx')
        await queryInterface.removeIndex('historykegiatan-table', 'history_bap_unique')
        await queryInterface.removeColumn('historykegiatan-table', 'approvedAt')
        await queryInterface.removeColumn('historykegiatan-table', 'approvedBy')
        await queryInterface.removeColumn('historykegiatan-table', 'idKelasDosen')
    }
};
