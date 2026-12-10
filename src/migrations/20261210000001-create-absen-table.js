'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
    async up(queryInterface, Sequelize) {
        await queryInterface.createTable('absen-table', {
            idAbsen: {
                type: Sequelize.INTEGER,
                autoIncrement: true,
                primaryKey: true,
            },
            idUser: {
                type: Sequelize.STRING,
                allowNull: false,
                references: {
                    model: 'user-table',
                    key: 'idUser'
                },
                onDelete: 'CASCADE',
                onUpdate: 'CASCADE'
            },
            statusKehadiran: {
                type: Sequelize.ENUM('Hadir', 'Tidak Hadir'),
                allowNull: false
            },
            deskripsi: {
                type: Sequelize.STRING,
                allowNull: false
            },
            tanggalAbsen: {
                type: Sequelize.DATEONLY,
                allowNull: false
            },
            waktuAbsen: {
                type: Sequelize.DATE,
                allowNull: false,
                defaultValue: Sequelize.literal("CURRENT_TIMESTAMP")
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

        await queryInterface.addIndex('absen-table', ['idUser', 'tanggalAbsen'], {
            unique: true,
            name: 'absen_user_tanggal_unique'
        })
    },

    async down(queryInterface) {
        await queryInterface.removeIndex('absen-table', 'absen_user_tanggal_unique')
        await queryInterface.dropTable('absen-table')
        await queryInterface.sequelize.query(
            'DROP TYPE IF EXISTS "enum_absen-table_statusKehadiran"'
        )
    }
};
