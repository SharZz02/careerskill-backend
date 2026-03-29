const Section = require('../models/section');
const SubSection = require('../models/subSection');
const { uploadImageToCloudinary } = require('../utils/imageUploader');


// ================ create SubSection ================
exports.createSubSection = async (req, res) => {
  try {
    // extract data
    const { title, description, sectionId } = req.body;

    // extract video file
    const videoFile = req.files?.video;

    // validation
    if (!title || !description || !videoFile || !sectionId) {
      return res.status(400).json({
        success: false,
        message: "All fields are required",
      });
    }

    // upload video to cloudinary
    const videoFileDetails = await uploadImageToCloudinary(
      videoFile,
      process.env.FOLDER_NAME
    );

    // debug (optional but useful)
    console.log("Cloudinary duration:", videoFileDetails.duration);

    // ✅ ALWAYS STORE NUMBER (SECONDS)
    const durationInSeconds = Math.floor(videoFileDetails.duration || 0);

    // create subsection
    const subSectionDetails = await SubSection.create({
      title,
      description,
      videoUrl: videoFileDetails.secure_url,
      timeDuration: durationInSeconds,
    });

    // update section
    const updatedSection = await Section.findByIdAndUpdate(
      sectionId,
      { $push: { subSection: subSectionDetails._id } },
      { new: true }
    ).populate("subSection");

    // response
    return res.status(200).json({
      success: true,
      data: updatedSection,
      message: "SubSection created successfully",
    });

  } catch (error) {
    console.error("Error while creating SubSection:", error);
    return res.status(500).json({
      success: false,
      message: "Error while creating SubSection",
      error: error.message,
    });
  }
};



// ================ update SubSection ================
exports.updateSubSection = async (req, res) => {
  try {
    const { sectionId, subSectionId, title, description } = req.body;

    // validation
    if (!subSectionId) {
      return res.status(400).json({
        success: false,
        message: "SubSection ID is required",
      });
    }

    // find subsection
    const subSection = await SubSection.findById(subSectionId);

    if (!subSection) {
      return res.status(404).json({
        success: false,
        message: "SubSection not found",
      });
    }

    // update fields
    if (title) subSection.title = title;
    if (description) subSection.description = description;

    // if new video uploaded
    if (req.files && req.files.video) {
      const video = req.files.video;

      const uploadDetails = await uploadImageToCloudinary(
        video,
        process.env.FOLDER_NAME
      );

      console.log("Updated video duration:", uploadDetails.duration);

      subSection.videoUrl = uploadDetails.secure_url;

      // ✅ FIXED duration
      subSection.timeDuration = Math.floor(uploadDetails.duration || 0);
    }

    // save changes
    await subSection.save();

    // get updated section
    const updatedSection = await Section.findById(sectionId).populate("subSection");

    return res.status(200).json({
      success: true,
      data: updatedSection,
      message: "SubSection updated successfully",
    });

  } catch (error) {
    console.error("Error while updating SubSection:", error);
    return res.status(500).json({
      success: false,
      message: "Error while updating SubSection",
      error: error.message,
    });
  }
};



// ================ delete SubSection ================
exports.deleteSubSection = async (req, res) => {
  try {
    const { subSectionId, sectionId } = req.body;

    // remove subsection from section
    await Section.findByIdAndUpdate(sectionId, {
      $pull: { subSection: subSectionId },
    });

    // delete subsection
    const deletedSubSection = await SubSection.findByIdAndDelete(subSectionId);

    if (!deletedSubSection) {
      return res.status(404).json({
        success: false,
        message: "SubSection not found",
      });
    }

    // updated section
    const updatedSection = await Section.findById(sectionId).populate("subSection");

    return res.status(200).json({
      success: true,
      data: updatedSection,
      message: "SubSection deleted successfully",
    });

  } catch (error) {
    console.error("Error while deleting SubSection:", error);
    return res.status(500).json({
      success: false,
      message: "Error while deleting SubSection",
      error: error.message,
    });
  }
};