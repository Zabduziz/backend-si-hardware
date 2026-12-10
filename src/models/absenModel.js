'use Strict'
const { Model } = require('sequelize')
module.exports = (sequelize, DataTypes) => {
    class absenModel extends Model {
        static associate(models) {
            this.belongsTo(models.userModel, { foreignKey: 'idUser' })
        }
    }
    absenModel.init({
        idAbsen: {
            type: DataTypes.INTEGER,
            autoIncrement: true,
            primaryKey: true,
        },
        idUser: {
            type: DataTypes.STRING,
            allowNull: false,
            references: {
                model: 'user-table',
                key: 'idUser'
            },
            onDelete: 'CASCADE',
            onUpdate: 'CASCADE'
        },
        statusKehadiran: {
            type: DataTypes.ENUM('Hadir', 'Tidak Hadir'),
            allowNull: false
        },
        deskripsi: {
            type: DataTypes.STRING,
            allowNull: false
        },
        tanggalAbsen: {
            type: DataTypes.DATEONLY,
            allowNull: false
        },
        waktuAbsen: {
            type: DataTypes.DATE,
            allowNull: false,
            defaultValue: sequelize.literal("CURRENT_TIMESTAMP")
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
        modelName: 'absenModel',
        tableName: 'absen-table',
        timestamps: true,
    })
    return absenModel
}
