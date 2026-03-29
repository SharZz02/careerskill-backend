const Course = require('../models/course');
const User = require('../models/user');
const Category = require('../models/category');
const Section = require('../models/section');
const SubSection = require('../models/subSection');
const CourseProgress = require('../models/courseProgress');

const { uploadImageToCloudinary, deleteResourceFromCloudinary } = require('../utils/imageUploader');
const { convertSecondsToDuration } = require("../utils/secToDuration");


// ================ create new course ================
exports.createCourse = async (req, res) => {
  try {
    let {
      courseName,
      courseDescription,
      whatYouWillLearn,
      price,
      category,
      instructions: _instructions,
      status,
      tag: _tag,
    } = req.body;

    const tag = JSON.parse(_tag);
    const instructions = JSON.parse(_instructions);

    const thumbnail = req.files?.thumbnailImage;

    if (!courseName || !courseDescription || !whatYouWillLearn || !price ||
      !category || !thumbnail || !instructions.length || !tag.length) {
      return res.status(400).json({
        success: false,
        message: 'All fields are required',
      });
    }

    if (!status) status = "Draft";

    const instructorId = req.user.id;

    const categoryDetails = await Category.findById(category);
    if (!categoryDetails) {
      return res.status(404).json({
        success: false,
        message: 'Category not found',
      });
    }

    const thumbnailDetails = await uploadImageToCloudinary(
      thumbnail,
      process.env.FOLDER_NAME
    );

    const newCourse = await Course.create({
      courseName,
      courseDescription,
      instructor: instructorId,
      whatYouWillLearn,
      price,
      category: categoryDetails._id,
      tag,
      status,
      instructions,
      thumbnail: thumbnailDetails.secure_url,
    });

    await User.findByIdAndUpdate(instructorId, {
      $push: { courses: newCourse._id },
    });

    await Category.findByIdAndUpdate(category, {
      $push: { courses: newCourse._id },
    });

    return res.status(200).json({
      success: true,
      data: newCourse,
      message: 'Course created successfully',
    });

  } catch (error) {
    console.error('Create Course Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Error while creating course',
      error: error.message,
    });
  }
};


// ================ get all courses ================
exports.getAllCourses = async (req, res) => {
  try {
    const allCourses = await Course.find({})
      .select("courseName courseDescription price thumbnail instructor ratingAndReviews studentsEnrolled")
      .populate("instructor", "firstName lastName email image");

    return res.status(200).json({
      success: true,
      data: allCourses,
    });

  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false });
  }
};


// ================ get course details ================
exports.getCourseDetails = async (req, res) => {
  try {
    const { courseId } = req.body;

    const courseDetails = await Course.findById(courseId)
      .populate({
        path: "instructor",
        populate: { path: "additionalDetails" },
      })
      .populate("category")
      .populate("ratingAndReviews")
      .populate({
        path: "courseContent",
        populate: {
          path: "subSection",
          select: "-videoUrl",
        },
      });

    if (!courseDetails) {
      return res.status(404).json({
        success: false,
        message: "Course not found",
      });
    }

    let totalDurationInSeconds = 0;

    courseDetails.courseContent.forEach((section) => {
      section.subSection.forEach((sub) => {
        const duration = Number(sub.timeDuration);
        if (!isNaN(duration)) {
          totalDurationInSeconds += duration;
        }
      });
    });

    const totalDuration = convertSecondsToDuration(totalDurationInSeconds);

    return res.status(200).json({
      success: true,
      data: {
        courseDetails,
        totalDuration,
      },
    });

  } catch (error) {
    console.error("Get Course Details Error:", error);
    return res.status(500).json({ success: false });
  }
};


// ================ get full course details ================
exports.getFullCourseDetails = async (req, res) => {
  try {
    const { courseId } = req.body;
    const userId = req.user.id;

    const courseDetails = await Course.findById(courseId)
      .populate({
        path: "instructor",
        populate: { path: "additionalDetails" },
      })
      .populate("category")
      .populate("ratingAndReviews")
      .populate({
        path: "courseContent",
        populate: { path: "subSection" },
      });

    if (!courseDetails) {
      return res.status(404).json({ success: false });
    }

    const progress = await CourseProgress.findOne({
      courseID: courseId,
      userId,
    });

    let totalDurationInSeconds = 0;

    courseDetails.courseContent.forEach((section) => {
      section.subSection.forEach((sub) => {
        const duration = Number(sub.timeDuration);
        if (!isNaN(duration)) {
          totalDurationInSeconds += duration;
        }
      });
    });

    const totalDuration = convertSecondsToDuration(totalDurationInSeconds);

    return res.status(200).json({
      success: true,
      data: {
        courseDetails,
        totalDuration,
        completedVideos: progress?.completedVideos || [],
      },
    });

  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false });
  }
};


// ================ EDIT COURSE ================
exports.editCourse = async (req, res) => {
  try {
    const { courseId } = req.body;
    const updates = req.body;

    const course = await Course.findById(courseId);

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found",
      });
    }

    if (req.files?.thumbnailImage) {
      const thumbnail = req.files.thumbnailImage;

      const uploaded = await uploadImageToCloudinary(
        thumbnail,
        process.env.FOLDER_NAME
      );

      course.thumbnail = uploaded.secure_url;
    }

    for (const key in updates) {
      if (updates.hasOwnProperty(key)) {
        if (key === "tag" || key === "instructions") {
          course[key] = JSON.parse(updates[key]);
        } else {
          course[key] = updates[key];
        }
      }
    }

    await course.save();

    return res.status(200).json({
      success: true,
      message: "Course updated successfully",
      data: course,
    });

  } catch (error) {
    console.error("Edit Course Error:", error);
    return res.status(500).json({
      success: false,
      message: "Error while editing course",
    });
  }
};


// ================ delete course ================
exports.deleteCourse = async (req, res) => {
  try {
    const { courseId } = req.body;

    const course = await Course.findById(courseId);
    if (!course) {
      return res.status(404).json({ success: false });
    }

    for (const studentId of course.studentsEnrolled) {
      await User.findByIdAndUpdate(studentId, {
        $pull: { courses: courseId },
      });
    }

    await deleteResourceFromCloudinary(course.thumbnail);

    for (const sectionId of course.courseContent) {
      const section = await Section.findById(sectionId);

      if (section) {
        for (const subId of section.subSection) {
          const sub = await SubSection.findById(subId);
          if (sub) {
            await deleteResourceFromCloudinary(sub.videoUrl);
          }
          await SubSection.findByIdAndDelete(subId);
        }
      }

      await Section.findByIdAndDelete(sectionId);
    }

    await Course.findByIdAndDelete(courseId);

    return res.status(200).json({
      success: true,
      message: "Course deleted",
    });

  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false });
  }
};


// ================ instructor courses (FIXED) ================
exports.getInstructorCourses = async (req, res) => {
  try {
    const instructorId = req.user.id;

    const courses = await Course.find({ instructor: instructorId })
      .populate({
        path: "courseContent",
        populate: {
          path: "subSection",
        },
      })
      .sort({ createdAt: -1 });

    const updatedCourses = courses.map((course) => {
      let totalDuration = 0;

      if (course.courseContent && course.courseContent.length > 0) {
        course.courseContent.forEach((section) => {
          if (section.subSection && section.subSection.length > 0) {
            section.subSection.forEach((sub) => {
              const duration = Number(sub.timeDuration);
              if (!isNaN(duration)) {
                totalDuration += duration;
              }
            });
          }
        });
      }

      return {
        ...course.toObject(),
        timeDuration: totalDuration,
      };
    });

    return res.status(200).json({
      success: true,
      data: updatedCourses,
    });

  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false });
  }
};