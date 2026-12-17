'use Strict'
const { Model } = require('sequelize')
module.exports = (sequelize, DataTypes) => {
    class userModel extends Model {
        static associate(models) {
            this.belongsTo(models.roleModel, {foreignKey: 'idRole'})
            this.hasMany(models.historyKegiatanModel, {foreignKey: 'idUser'})
            this.hasMany(models.absenModel, {foreignKey: 'idUser'})
        }
    }
    userModel.init({
        idUser: {
            type: DataTypes.STRING,
            allowNull: false,
            unique: true,
            primaryKey: true,
        },
        idRole: {
            type: DataTypes.STRING,
            allowNull: false,
            references: {
                model: 'role-table',
                key: 'idRole'
            },
            onDelete: 'CASCADE',
            onUpdate: 'CASCADE',
        },
        email: {
            type: DataTypes.STRING,
            allowNull: false,
            unique: true
        },
        nama: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        nim: {
            type: DataTypes.STRING,
            allowNull: true,
            unique: true
        },
        password: {
            type: DataTypes.STRING,
            allowNull: true
        },
        authProvider: {
            type: DataTypes.STRING,
            allowNull: false,
            defaultValue: 'local'
        },
        googleSub: {
            type: DataTypes.STRING,
            allowNull: true,
            unique: true
        },
        status: {
            type: DataTypes.ENUM('PENDING', 'ACTIVE', 'REJECTED', 'DISABLED'),
            allowNull: false,
            defaultValue: 'PENDING'
        },
        rejectedAt: {
            type: DataTypes.DATE,
            allowNull: true
        },
        rejectedById: {
            type: DataTypes.STRING,
            allowNull: true,
            references: {
                model: 'user-table',
                key: 'idUser'
            },
            onDelete: 'SET NULL',
            onUpdate: 'CASCADE'
        },
        rejectionReason: {
            type: DataTypes.TEXT,
            allowNull: true
        },
        createdAt: {
            type: DataTypes.DATE,
            allowNull: false,
            defaultValue: sequelize.literal("CURRENT_TIMESTAMP")
        },
        updatedAt: {
            type: DataTypes.DATE,
            allowNull: false,
            defaultValue: sequelize.literal("CURRENT_TIMESTAMP")
        }
    }, {
        sequelize,
        modelName: 'userModel',
        tableName: 'user-table',
        timestamps: true,
    })
    return userModel
}