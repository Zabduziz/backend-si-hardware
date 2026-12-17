'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
    async up(queryInterface, Sequelize) {
        // Tambah dulu dengan default PENDING agar baris lama valid.
        await queryInterface.addColumn('user-table', 'status', {
            type: Sequelize.ENUM('PENDING', 'ACTIVE', 'REJECTED', 'DISABLED'),
            allowNull: false,
            defaultValue: 'PENDING'
        })

        // Data lama: isActive=true -> ACTIVE, false -> PENDING (belum ada info penolakan).
        await queryInterface.sequelize.query(
            `UPDATE "user-table"
             SET "status" = 'ACTIVE'
             WHERE "isActive" = true`
        )

        await queryInterface.addColumn('user-table', 'rejectedAt', {
            type: Sequelize.DATE,
            allowNull: true
        })

        await queryInterface.addColumn('user-table', 'rejectedById', {
            type: Sequelize.STRING,
            allowNull: true,
            references: {
                model: 'user-table',
                key: 'idUser'
            },
            onDelete: 'SET NULL',
            onUpdate: 'CASCADE'
        })

        await queryInterface.addColumn('user-table', 'rejectionReason', {
            type: Sequelize.TEXT,
            allowNull: true
        })

        await queryInterface.removeColumn('user-table', 'isActive')
    },

    async down(queryInterface, Sequelize) {
        await queryInterface.addColumn('user-table', 'isActive', {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false
        })

        // Kembalikan ACTIVE -> true; PENDING/REJECTED/DISABLED -> false.
        await queryInterface.sequelize.query(
            `UPDATE "user-table"
             SET "isActive" = ("status" = 'ACTIVE')`
        )

        await queryInterface.removeColumn('user-table', 'rejectionReason')
        await queryInterface.removeColumn('user-table', 'rejectedById')
        await queryInterface.removeColumn('user-table', 'rejectedAt')
        await queryInterface.removeColumn('user-table', 'status')
        await queryInterface.sequelize.query(
            'DROP TYPE IF EXISTS "enum_user-table_status"'
        )
    }
};
