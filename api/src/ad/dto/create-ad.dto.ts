export default interface CreateAdDto {
  university: string;
  courseTitle: string;
  pricePerHour: number;
  deliveryMode: 'online' | 'in_person' | 'both';
}