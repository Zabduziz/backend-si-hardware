'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
    async up(queryInterface, Sequelize) {
        await queryInterface.addColumn('user-table', 'authProvider', {
            type: Sequelize.STRING,
            allowNull: false,
            defaultValue: 'local'
        })
        await queryInterface.changeColumn('user-table', 'password', {
            type: Sequelize.STRING,
            allowNull: true
        })
        await queryInterface.changeColumn('user-table', 'nim', {
            type: Sequelize.STRING,
            allowNull: true
        })
    },

    async down(queryInterface, Sequelize) {
        await queryInterface.bulkDelete('user-table', { authProvider: 'google' })
        await queryInterface.changeColumn('user-table', 'nim', {
            type: Sequelize.STRING,
            allowNull: false
        })
        await queryInterface.changeColumn('user-table', 'password', {
            type: Sequelize.STRING,
            allowNull: false
        })
        await queryInterface.removeColumn('user-table', 'authProvider')
    }
};
