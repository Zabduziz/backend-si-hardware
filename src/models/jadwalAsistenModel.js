'use Strict'
const { Model } = require('sequelize')
module.exports = (sequelize, DataTypes) => {
    class jadwalAsistenModel extends Model {
        static associate(models) {
            this.belongsTo(models.userModel, {
                foreignKey: 'uploadedBy',
                as: 'uploader',
                onDelete: 'SET NULL',
                onUpdate: 'CASCADE'
            })
        }
    }
    jadwalAsistenModel.init({
        idJadwal: {
            type: DataTypes.INTEGER,
            autoIncrement: true,
            primaryKey: true,
            allowNull: false
        },
        gambarPath: {
            type: DataTypes.STRING,
            allowNull: false
        },
        uploadedBy: {
            type: DataTypes.STRING,
            allowNull: true,
            references: {
                model: 'user-table',
                key: 'idUser'
            },
            onDelete: 'SET NULL',
            onUpdate: 'CASCADE'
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
        modelName: 'jadwalAsistenModel',
        tableName: 'jadwal-asisten-table',
        timestamps: true
    })
    return jadwalAsistenModel
}
