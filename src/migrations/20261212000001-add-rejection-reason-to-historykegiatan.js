'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
    async up(queryInterface, Sequelize) {
        // Alasan penolakan wajib diisi admin saat rejected; null untuk pending/approved.
        await queryInterface.addColumn('historykegiatan-table', 'rejectionReason', {
            type: Sequelize.TEXT,
            allowNull: true
        })
    },

    async down(queryInterface) {
        await queryInterface.removeColumn('historykegiatan-table', 'rejectionReason')
    }
};
