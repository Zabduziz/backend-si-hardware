'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
    async up(queryInterface, Sequelize) {
        await queryInterface.createTable('jadwal-asisten-table', {
            idJadwal: {
                type: Sequelize.INTEGER,
                allowNull: false,
                autoIncrement: true,
                primaryKey: true,
            },
            gambarPath: {
                type: Sequelize.STRING,
                allowNull: false
            },
            uploadedBy: {
                type: Sequelize.STRING,
                allowNull: true,
                references: {
                    model: 'user-table',
                    key: 'idUser'
                },
                onDelete: 'SET NULL',
                onUpdate: 'CASCADE'
            },
            createdAt: {
                type: Sequelize.DATE,
                allowNull: false,
                defaultValue: Sequelize.literal("CURRENT_TIMESTAMP")
            },
            updatedAt: {
                type: Sequelize.DATE,
                allowNull: false,
                defaultValue: Sequelize.literal("CURRENT_TIMESTAMP")
            }
        })
    },

    async down(queryInterface) {
        await queryInterface.dropTable('jadwal-asisten-table')
    }
};
