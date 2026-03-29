const mongoose = require('mongoose');

exports.connectDB = () => {
    mongoose.connect("mongodb://127.0.0.1:27017/lms", {
        useNewUrlParser: true,
        useUnifiedTopology: true
    })
        .then(() => {
            console.log("Database connected successfully");
        })
        .catch((error) => {
            console.log("Error while connecting server with Database");
            console.error(error);
            process.exit(1);
        });
};