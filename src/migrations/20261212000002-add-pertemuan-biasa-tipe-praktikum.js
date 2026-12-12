'use strict'

/** @type {import('sequelize-cli').Migration} */
module.exports = {
    async up(queryInterface, Sequelize) {
        // Penanda tipe praktikum yang tidak memeriksa perangkat.
        await queryInterface.addColumn('tipepraktikum-table', 'butuhPerangkat', {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: true
        })

        await queryInterface.sequelize.query(`
            INSERT INTO "tipepraktikum-table"
                ("idPraktikum", "namaPraktikum", "butuhPerangkat", "createdAt", "updatedAt")
            VALUES ('PRTK00005', 'Pertemuan Biasa', false, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
            ON CONFLICT ("idPraktikum") DO UPDATE
            SET "namaPraktikum" = EXCLUDED."namaPraktikum",
                "butuhPerangkat" = false,
                "updatedAt" = CURRENT_TIMESTAMP
        `)
    },

    async down(queryInterface) {
        // PRTK00005 sengaja tidak dihapus: FK historyKegiatan onDelete CASCADE
        // akan menghapus laporan yang sudah memakai tipe ini.
        await queryInterface.removeColumn('tipepraktikum-table', 'butuhPerangkat')
    }
}
