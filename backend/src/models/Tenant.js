const mongoose = require("mongoose")

const tenantSchema = new mongoose.Schema(
    {
      owner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        index: true,
      },
  
      property: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Property",
        required: true
      },
  
      fullName: {
        type: String,
        required: true
    },

      mobile: {
        type: String,
        required: true,
        unique: true
      },
  
      email: {
        type: String
      },

      AadharNo: {
        type: String
      },

      Address: {
        type: String
      },

      roomNumber: {
        type: String,
        required: true
      },
  
      monthlyRent: {
        type: Number,
        required: true
      },

      securityDeposite: {
        type: Number,
      },

      depositStatus: {
        type: String,
        enum: ["Held", "Refunded", "Partially Refunded"],
        default: "Held",
      },

      status: {
        type: String,
        enum: ["active", "inactive"],
        default: "active",
      },

      /** Set when status becomes inactive; cleared on reactivation. Used to hide post-inactive billing. */
      inactiveSince: {
        type: Date,
        default: null,
      },

      /** Soft-delete (recycle bin); purged after retention */
      deletedAt: {
        type: Date,
        default: null,
        index: true,
      },
  
      leaseStart: { type: Date, default: Date.now, required: true},

      leaseEnd: { type: Date},

      moveIn: { type: Date, default: Date.now},

      emergencyContact: {
        name: String,
        mobile: String
      },

      notes: {
        type: String
      },

      tenantPhoto: {
        url: {
          type: String
        },
        public_id: {
          type: String
        }
      },
      aadharPhoto: {
        url: {
          type: String
        },
        public_id: {
          type: String
        }
      }
    },
    { timestamps: true }
  );

module.exports = mongoose.model("Tenant", tenantSchema);