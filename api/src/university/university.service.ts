import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  normalizeUniversityName,
  universitySlug,
} from './university-normalization';
import {
  CreateUniversityDto,
  SuggestUniversityDto,
} from './dto/create-university.dto';
import { assertPermission } from '../auth/permissions';

@Injectable()
export default class UniversityService {
  constructor(private prisma: PrismaService) {}

  async listUniversities(search?: string) {
    const normalizedSearch = search
      ? normalizeUniversityName(search)
      : undefined;

    return this.prisma.university.findMany({
      where: {
        isActive: true,
        ...(normalizedSearch
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                {
                  aliases: {
                    some: { normalizedName: { contains: normalizedSearch } },
                  },
                },
              ],
            }
          : {}),
      },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        slug: true,
        city: true,
        country: true,
        aliases: { select: { name: true } },
        _count: { select: { ads: true } },
      },
      take: 50,
    });
  }

  async getUniversity(id: string) {
    const university = await this.prisma.university.findUnique({
      where: { id },
      include: {
        courses: { where: { isActive: true }, orderBy: { title: 'asc' } },
        aliases: { orderBy: { name: 'asc' } },
        _count: { select: { ads: true } },
      },
    });
    if (!university) {
      throw new NotFoundException('University not found');
    }
    return university;
  }

  async createUniversity(
    dto: CreateUniversityDto,
    adminId: string,
    roles: readonly string[],
  ) {
    assertPermission(roles, 'universities:manage');
    const normalizedName = normalizeUniversityName(dto.name);
    const existing = await this.prisma.universityAlias.findUnique({
      where: { normalizedName },
    });
    if (existing) {
      throw new BadRequestException('University name or alias already exists');
    }

    const slug = dto.slug.toLocaleLowerCase('en-US');
    return this.prisma.$transaction(async (tx) => {
      const university = await tx.university.create({
        data: {
          name: dto.name.trim(),
          slug,
          city: dto.city?.trim(),
          country: dto.country?.trim() || 'Iran',
          isActive: dto.isActive ?? true,
        },
      });
      await tx.universityAlias.create({
        data: {
          universityId: university.id,
          name: dto.name.trim(),
          normalizedName,
        },
      });
      await tx.auditLog.create({
        data: {
          userId: adminId,
          action: 'create_university',
          targetType: 'university',
          targetId: university.id,
          details: `Created university: ${university.name}`,
        },
      });
      return university;
    });
  }

  async suggestUniversity(dto: SuggestUniversityDto, userId: string) {
    const normalizedName = normalizeUniversityName(dto.name);
    const existingAlias = await this.prisma.universityAlias.findUnique({
      where: { normalizedName },
    });
    if (existingAlias) {
      throw new BadRequestException('University already exists');
    }

    const pending = await this.prisma.universitySuggestion.findFirst({
      where: { normalizedName, status: 'pending' },
    });
    if (pending) {
      throw new BadRequestException(
        'This university is already awaiting review',
      );
    }

    return this.prisma.universitySuggestion.create({
      data: {
        name: dto.name.trim(),
        normalizedName,
        city: dto.city?.trim(),
        country: dto.country?.trim() || 'Iran',
        reason: dto.reason?.trim(),
        submittedById: userId,
      },
      select: {
        id: true,
        name: true,
        status: true,
        createdAt: true,
      },
    });
  }

  async listSuggestions(roles: readonly string[]) {
    assertPermission(roles, 'universities:manage');
    return this.prisma.universitySuggestion.findMany({
      where: { status: 'pending' },
      orderBy: { createdAt: 'asc' },
      include: {
        submittedBy: { select: { id: true, username: true } },
      },
    });
  }

  async approveSuggestion(
    id: string,
    adminId: string,
    roles: readonly string[],
  ) {
    assertPermission(roles, 'universities:manage');
    const suggestion = await this.prisma.universitySuggestion.findUnique({
      where: { id },
    });
    if (!suggestion) {
      throw new NotFoundException('University suggestion not found');
    }
    if (suggestion.status !== 'pending') {
      throw new BadRequestException('University suggestion is not pending');
    }
    const existingAlias = await this.prisma.universityAlias.findUnique({
      where: { normalizedName: suggestion.normalizedName },
    });
    if (existingAlias) {
      throw new BadRequestException('University name or alias already exists');
    }

    return this.prisma.$transaction(async (tx) => {
      const university = await tx.university.create({
        data: {
          name: suggestion.name,
          slug: universitySlug(suggestion.name, suggestion.id),
          city: suggestion.city,
          country: suggestion.country,
          isActive: true,
        },
      });
      await tx.universityAlias.create({
        data: {
          universityId: university.id,
          name: suggestion.name,
          normalizedName: suggestion.normalizedName,
        },
      });
      const reviewed = await tx.universitySuggestion.update({
        where: { id },
        data: {
          status: 'approved',
          reviewedById: adminId,
          approvedUniversityId: university.id,
        },
      });
      await tx.auditLog.create({
        data: {
          userId: adminId,
          action: 'approve_university_suggestion',
          targetType: 'university_suggestion',
          targetId: id,
          details: `Approved "${suggestion.name}" as university ${university.id}`,
        },
      });
      return { suggestion: reviewed, university };
    });
  }

  async rejectSuggestion(
    id: string,
    adminId: string,
    reason: string | undefined,
    roles: readonly string[],
  ) {
    assertPermission(roles, 'universities:manage');
    const suggestion = await this.prisma.universitySuggestion.findUnique({
      where: { id },
    });
    if (!suggestion) {
      throw new NotFoundException('University suggestion not found');
    }
    if (suggestion.status !== 'pending') {
      throw new BadRequestException('University suggestion is not pending');
    }
    if (typeof reason !== 'string' || !reason.trim()) {
      throw new BadRequestException('A rejection reason is required');
    }

    return this.prisma.$transaction(async (tx) => {
      const reviewed = await tx.universitySuggestion.update({
        where: { id },
        data: {
          status: 'rejected',
          reviewReason: reason.trim(),
          reviewedById: adminId,
        },
      });
      await tx.auditLog.create({
        data: {
          userId: adminId,
          action: 'reject_university_suggestion',
          targetType: 'university_suggestion',
          targetId: id,
          details: `Rejected "${suggestion.name}". Reason: ${reason.trim()}`,
        },
      });
      return reviewed;
    });
  }

  async mergeUniversities(
    sourceId: string,
    targetId: string,
    adminId: string,
    roles: readonly string[],
    reason: string,
  ) {
    assertPermission(roles, 'universities:manage');

    if (sourceId === targetId) {
      throw new BadRequestException('Cannot merge a university into itself');
    }

    if (typeof reason !== 'string' || !reason.trim()) {
      throw new BadRequestException('A merge reason is required');
    }

    const [source, target] = await Promise.all([
      this.prisma.university.findUnique({ where: { id: sourceId } }),
      this.prisma.university.findUnique({ where: { id: targetId } }),
    ]);

    if (!source || !target) {
      throw new NotFoundException('University not found');
    }

    if (!target.isActive) {
      throw new BadRequestException('Target university is not active');
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.universityAlias.updateMany({
        where: { universityId: sourceId },
        data: { universityId: targetId },
      });

      await tx.user.updateMany({
        where: { universityId: sourceId },
        data: { universityId: targetId, university: target.name },
      });

      await tx.ad.updateMany({
        where: { universityId: sourceId },
        data: { universityId: targetId, university: target.name },
      });

      await tx.course.updateMany({
        where: { universityId: sourceId },
        data: { universityId: targetId },
      });

      await tx.university.update({
        where: { id: sourceId },
        data: { isActive: false, moderationReason: 'Merged into another university' },
      });

      await tx.auditLog.create({
        data: {
          userId: adminId,
          action: 'merge_university',
          targetType: 'university',
          targetId: sourceId,
          details: `Merged university "${source.name}" into "${target.name}". Reason: ${reason.trim()}`,
        },
      });

      return { sourceId, targetId, reason: reason.trim() };
    });
  }
}
