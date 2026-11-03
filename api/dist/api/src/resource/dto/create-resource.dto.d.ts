export default class CreateResourceDto {
    userId: string;
    title: string;
    course: string;
    type: 'book' | 'notes' | 'summary';
    condition: 'new' | 'good' | 'fair';
    price: number;
    isDigital?: boolean;
    description?: string;
}
