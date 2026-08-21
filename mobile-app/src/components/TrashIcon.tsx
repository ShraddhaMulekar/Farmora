import Svg, { Path } from 'react-native-svg';

type TrashIconProps = {
  size?: number;
  color?: string;
};

function TrashIcon({ size = 16, color = '#dc2626' }: TrashIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M9 3h6a1 1 0 0 1 1 1v1h4a1 1 0 1 1 0 2h-1.06l-1.1 12.12A2 2 0 0 1 15.85 21H8.15a2 2 0 0 1-1.99-1.88L5.06 7H4a1 1 0 1 1 0-2h4V4a1 1 0 0 1 1-1Zm1 2h4V5h-4v0Zm-1.93 2 1.06 11.7h5.74L15.93 7H8.07ZM10 9.5a1 1 0 0 1 1 1v6a1 1 0 1 1-2 0v-6a1 1 0 0 1 1-1Zm4 0a1 1 0 0 1 1 1v6a1 1 0 1 1-2 0v-6a1 1 0 0 1 1-1Z"
        fill={color}
      />
    </Svg>
  );
}

export default TrashIcon;
