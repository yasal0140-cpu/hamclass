import CourseService from './course.service';
import { CreateCourseDto } from './dto/create-course.dto';
export default class CourseController {
    private courseService;
    constructor(courseService: CourseService);
    listCourses(universityId?: string): Promise<({
        university: {
            id: string;
            name: string;
            slug: string;
        };
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        universityId: string;
        isActive: boolean;
        title: string;
        code: string | null;
    })[]>;
    getCourse(id: string): Promise<{
        university: {
            id: string;
            moderationReason: string | null;
            createdAt: Date;
            updatedAt: Date;
            name: string;
            slug: string;
            city: string | null;
            country: string;
            isActive: boolean;
        };
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        universityId: string;
        isActive: boolean;
        title: string;
        code: string | null;
    }>;
    createCourse(dto: CreateCourseDto): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        universityId: string;
        isActive: boolean;
        title: string;
        code: string | null;
    }>;
}
